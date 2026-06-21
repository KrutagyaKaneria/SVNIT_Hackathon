const fs = require("fs-extra");
const path = require("path");
const { secondsToSRTTime } = require("./timeUtils");
const { isEmotionWord, isItemWord } = require("./cinematicEffects");

const MAX_LINE_CHARS = 42;
const MAX_LINES = 2;

/**
 * Break text into subtitle chunks of max ~42 chars per line, max 2 lines.
 * Returns array of { text, wordCount } objects.
 */
function breakIntoSubtitleChunks(text) {
    const words = text.split(/\s+/).filter(w => w.length > 0);
    if (words.length === 0) return [];

    const chunks = [];
    let currentLines = [];
    let currentLine = "";

    for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;

        if (testLine.length > MAX_LINE_CHARS) {
            if (currentLine) {
                currentLines.push(currentLine);
            }

            if (currentLines.length >= MAX_LINES) {
                chunks.push({
                    text: currentLines.join("\n"),
                    wordCount: currentLines.join(" ").split(/\s+/).length
                });
                currentLines = [];
            }

            currentLine = word;
        } else {
            currentLine = testLine;
        }
    }

    if (currentLine) {
        currentLines.push(currentLine);
    }
    if (currentLines.length > 0) {
        chunks.push({
            text: currentLines.join("\n"),
            wordCount: currentLines.join(" ").split(/\s+/).length
        });
    }

    return chunks;
}

/**
 * Build a 2-line windowed display string for progressive word reveal.
 * As words accumulate, older words scroll off the top to keep max 2 lines.
 */
function buildWindowedText(wordsArray) {
    if (wordsArray.length === 0) return "";

    const combined = wordsArray.join(" ");

    // If it fits on 2 lines, just return it
    const lines = wrapToLines(combined);
    if (lines.length <= MAX_LINES) {
        return lines.join("\n");
    }

    // Take only the last 2 lines
    return lines.slice(-MAX_LINES).join("\n");
}

/**
 * Wrap text into lines of max MAX_LINE_CHARS
 */
function wrapToLines(text) {
    const words = text.split(/\s+/);
    const lines = [];
    let currentLine = "";

    for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        if (testLine.length > MAX_LINE_CHARS && currentLine) {
            lines.push(currentLine);
            currentLine = word;
        } else {
            currentLine = testLine;
        }
    }
    if (currentLine) lines.push(currentLine);

    return lines;
}

/**
 * Generate word-by-word progressive reveal SRT using Deepgram word timestamps.
 * Each SRT entry shows all words spoken up to that point (windowed to 2 lines).
 *
 * @param {Array} words - Array of { word, start, end } from Deepgram
 * @param {number} clipStartSec - Absolute start time of the clip in the source video
 * @param {number} clipDuration - Duration of the clip in seconds
 * @param {string} outputPath - Where to write the .srt file
 */
async function generateWordByWordSRT(words, clipStartSec, clipDuration, outputPath) {
    if (!words || words.length === 0) {
        await fs.writeFile(outputPath, "");
        return outputPath;
    }

    let srtContent = "";
    const accumulated = [];

    for (let i = 0; i < words.length; i++) {
        const w = words[i];
        accumulated.push(w.word);

        // Convert absolute timestamps to clip-local timestamps
        const localStart = Math.max(0, w.start - clipStartSec);
        const localEnd = (i < words.length - 1)
            ? Math.max(localStart + 0.05, words[i + 1].start - clipStartSec)
            : Math.min(localStart + 0.8, clipDuration - 0.05);

        // Clamp to clip duration
        const clampedEnd = Math.min(localEnd, clipDuration - 0.05);
        if (clampedEnd <= localStart) continue;

        const displayText = buildWindowedText([...accumulated]);

        srtContent += `${i + 1}\n`;
        srtContent += `${secondsToSRTTime(localStart)} --> ${secondsToSRTTime(clampedEnd)}\n`;
        srtContent += `${displayText}\n\n`;
    }

    await fs.writeFile(outputPath, srtContent.trim());
    return outputPath;
}

/**
 * Generate an SRT file for a single clip's local timeline (chunk-based fallback).
 * @param {string} text - The full spoken text of the clip
 * @param {number} clipDuration - Duration of the clip in seconds
 * @param {string} outputPath - Where to write the .srt file
 */
async function generateClipSRT(text, clipDuration, outputPath) {
    if (!text || text.trim().length === 0) {
        await fs.writeFile(outputPath, "");
        return outputPath;
    }

    const chunks = breakIntoSubtitleChunks(text.trim());
    if (chunks.length === 0) {
        await fs.writeFile(outputPath, "");
        return outputPath;
    }

    const totalWords = chunks.reduce((sum, c) => sum + c.wordCount, 0);
    const padding = 0.2;
    const usableDuration = Math.max(clipDuration - padding * 2, clipDuration * 0.8);

    let currentTime = padding;
    let srtContent = "";

    chunks.forEach((chunk, index) => {
        const chunkDuration = (chunk.wordCount / totalWords) * usableDuration;
        const startTime = currentTime;
        const endTime = Math.min(currentTime + chunkDuration, clipDuration - 0.1);

        srtContent += `${index + 1}\n`;
        srtContent += `${secondsToSRTTime(startTime)} --> ${secondsToSRTTime(endTime)}\n`;
        srtContent += `${chunk.text}\n\n`;

        currentTime = endTime;
    });

    await fs.writeFile(outputPath, srtContent.trim());
    return outputPath;
}

/**
 * Convert seconds to ASS timestamp format: H:MM:SS.CC (centiseconds)
 */
function secondsToASSTime(totalSeconds) {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
    const secs = String(Math.floor(totalSeconds % 60)).padStart(2, "0");
    const cs = String(Math.floor((totalSeconds % 1) * 100)).padStart(2, "0");
    return `${hrs}:${mins}:${secs}.${cs}`;
}

/**
 * Generate cinematic ASS subtitles — PHRASE-BASED approach.
 *
 * Instead of word-by-word (which causes blinking), this groups words
 * into short phrases (4-6 words) like real Instagram reels.
 *
 * Each phrase:
 *  - Shows as one clean block (no per-word changes)
 *  - Fades in smoothly (300ms)
 *  - Holds steady for its full duration
 *  - Fades out smoothly (200ms)
 *  - No flickering, no blinking, no redrawing
 *
 * @param {Array} words - Array of { word, start, end } from Deepgram
 * @param {number} clipStartSec - Absolute start time of clip in source video
 * @param {number} clipDuration - Duration of the clip in seconds
 * @param {string} outputPath - Where to write the .ass file
 */
async function generateCinematicASS(words, clipStartSec, clipDuration, outputPath) {
    if (!words || words.length === 0) {
        await fs.writeFile(outputPath, "");
        return outputPath;
    }

    // ── ASS Header with clean styling ──
    const header = `[Script Info]
Title: Cinematic Captions
ScriptType: v4.00+
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: None
PlayResX: 1080
PlayResY: 1920

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,62,&H00FFFFFF,&H000000FF,&H00000000,&HA0000000,1,0,0,0,100,100,1.5,0,4,1,1,2,60,60,280

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

    // ── Group words into phrases of 4-6 words ──
    const WORDS_PER_PHRASE = 5;
    const phrases = [];

    for (let i = 0; i < words.length; i += WORDS_PER_PHRASE) {
        const phraseWords = words.slice(i, i + WORDS_PER_PHRASE);
        if (phraseWords.length === 0) continue;

        // Build phrase text — highlight item keywords with accent color
        const phraseText = phraseWords.map(w => {
            if (isItemWord(w.word)) {
                // Warm gold accent + slight scale-up for image-generation keywords
                return `{\\c&H0080CFFF&\\fscx108\\fscy108}${w.word}{\\c&H00FFFFFF&\\fscx100\\fscy100}`;
            }
            return w.word;
        }).join(" ");
        const phraseStart = phraseWords[0].start;
        const phraseEnd = phraseWords[phraseWords.length - 1].end;

        phrases.push({
            text: phraseText,
            start: phraseStart,
            end: phraseEnd,
            words: phraseWords
        });
    }

    // ── Build ASS Dialogue entries — one per phrase ──
    let events = "";

    for (let i = 0; i < phrases.length; i++) {
        const phrase = phrases[i];

        // Convert to clip-local timestamps
        const localStart = Math.max(0, phrase.start - clipStartSec);
        // Extend end slightly to bridge to next phrase (no gap)
        let localEnd;
        if (i < phrases.length - 1) {
            // End when next phrase starts (small overlap for smooth transition)
            localEnd = Math.max(
                phrase.end - clipStartSec + 0.1,
                phrases[i + 1].start - clipStartSec + 0.05
            );
        } else {
            // Last phrase — hold a bit longer
            localEnd = Math.min(phrase.end - clipStartSec + 0.5, clipDuration - 0.05);
        }

        localEnd = Math.min(localEnd, clipDuration - 0.05);
        if (localEnd <= localStart) continue;

        // Wrap using plain text for line-length, but use styled text for display
        const plainText = phrase.words.map(w => w.word).join(" ");
        const wrappedPlain = wrapToLines(plainText).slice(0, MAX_LINES);

        // Re-apply item keyword styling to the wrapped lines
        const wrappedText = wrappedPlain.map(line => {
            return line.split(/\s+/).map(word => {
                if (isItemWord(word)) {
                    return `{\\c&H0080CFFF&\\fscx108\\fscy108}${word}{\\c&H00FFFFFF&\\fscx100\\fscy100}`;
                }
                return word;
            }).join(" ");
        }).join("\\N");

        const startTime = secondsToASSTime(localStart);
        const endTime = secondsToASSTime(localEnd);

        // Smooth 300ms fade-in, 200ms fade-out — clean and professional
        events += `Dialogue: 0,${startTime},${endTime},Default,,0,0,0,,{\\fad(300,200)}${wrappedText}\n`;
    }

    await fs.writeFile(outputPath, header + events);
    return outputPath;
}

module.exports = { generateClipSRT, generateWordByWordSRT, generateCinematicASS, breakIntoSubtitleChunks };
