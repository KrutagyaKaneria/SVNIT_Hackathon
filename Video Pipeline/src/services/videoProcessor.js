const ffmpeg = require("../config/ffmpeg");
const fs = require("fs-extra");
const path = require("path");
const { generateClipSRT, generateWordByWordSRT, generateCinematicASS } = require("../utils/srtGenerator");
const {
    detectKeywordMoments,
    buildCinematicVideoFilters,
    getTransitionConfig,
    buildAudioMasteringFilters,
    buildClipComplexFilter
} = require("../utils/cinematicEffects");
// const { generateItemImages, cleanupImages } = require("./imageService");

const uploadsDir = path.join(__dirname, "../../uploads");
const outputDir = path.join(__dirname, "../../output");
const clipsDir = path.join(outputDir, "clips");
const reelsDir = path.join(outputDir, "reels");

function hhmmssToSeconds(time) {
    const parts = time.split(":").map(Number);
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function getDuration(start, end) {
    return hhmmssToSeconds(end) - hhmmssToSeconds(start);
}

/**
 * Get the duration of a media file in seconds using ffprobe.
 */
function getFileDuration(filePath) {
    return new Promise((resolve, reject) => {
        ffmpeg.ffprobe(filePath, (err, metadata) => {
            if (err) return reject(err);
            resolve(metadata.format.duration);
        });
    });
}

async function processVideo(inputVideoPath, timestamps) {

    if (!inputVideoPath) {
        throw new Error("Input video path missing.");
    }

    if (!Array.isArray(timestamps) || timestamps.length === 0) {
        throw new Error("Timestamps invalid or empty.");
    }

    const musicPath = path.join(uploadsDir, "music.mp3");

    await fs.ensureDir(clipsDir);
    await fs.ensureDir(reelsDir);
    await fs.emptyDir(clipsDir);

    // ──────────────────────────────────────────────
    // 0️⃣ SKIPPING IMAGE GENERATION (User Requested)
    // ──────────────────────────────────────────────
    console.log("🔹 Skipping image generation (Pure Video Mode)...");

    // Collect all unique item keywords across all clips (still needed for cinematic effects)
    const clipMoments = [];
    for (const ts of timestamps) {
        clipMoments.push(detectKeywordMoments(ts.words || []));
    }

    // Track which keyword images have been used (no reuse across clips)
    // const usedImageKeys = new Set();

    console.log("🔹 Cutting clips with cinematic effects, captions...");

    // ──────────────────────────────────────────────
    // 1️⃣ CUT CLIPS WITH CINEMATIC PROCESSING
    // ──────────────────────────────────────────────

    for (let i = 0; i < timestamps.length; i++) {

        const { start, end, text, words } = timestamps[i];
        const duration = getDuration(start, end);
        const clipStartSec = hhmmssToSeconds(start);
        const outputPath = path.join(clipsDir, `clip${i}.mp4`);
        const moments = clipMoments[i];

        // ── Generate premium ASS captions (fallback to SRT) ──
        const assPath = path.join(clipsDir, `clip${i}.ass`);
        const srtPath = path.join(clipsDir, `clip${i}.srt`);
        const hasCaption = text && text.trim().length > 0;
        let useASS = false;
        let subtitlePath = null;

        if (hasCaption) {
            if (words && words.length > 0) {
                await generateCinematicASS(words, clipStartSec, duration, assPath);
                const assContent = await fs.readFile(assPath, "utf-8");
                if (assContent.trim().length > 0 && assContent.includes("[Events]")) {
                    useASS = true;
                    subtitlePath = assPath;
                }
                // Also generate SRT as fallback
                await generateWordByWordSRT(words, clipStartSec, duration, srtPath);
                if (!useASS) {
                    const srtContent = await fs.readFile(srtPath, "utf-8");
                    if (srtContent.trim().length > 0) subtitlePath = srtPath;
                }
            } else {
                await generateClipSRT(text, duration, srtPath);
                const srtContent = await fs.readFile(srtPath, "utf-8");
                if (srtContent.trim().length > 0) subtitlePath = srtPath;
            }
        }

        // ── NO IMAGE OVERLAYS ──
        const imageOverlay = null; // Forces pure video processing
        const imagePath = null;

        // ── Render clip ──
        if (imagePath && imageOverlay) {
            // Use complex filter for image overlay + video processing + subtitles
            const complexFilter = buildClipComplexFilter(
                duration, moments, clipStartSec, imageOverlay, subtitlePath, useASS
            );

            await new Promise((resolve, reject) => {
                const cmd = ffmpeg(inputVideoPath)
                    .setStartTime(start)
                    .setDuration(duration);

                // Add image as second input
                cmd.input(imagePath);

                cmd.complexFilter(complexFilter)
                    .outputOptions([
                        "-map [vout]",
                        "-map 0:a",
                        "-c:v libx264",
                        "-c:a aac",
                        "-preset slow",
                        "-crf 18",
                        "-pix_fmt yuv420p",
                        "-r 30",
                        "-shortest"
                    ])
                    .save(outputPath)
                    .on("stderr", (line) => console.log(line))
                    .on("end", resolve)
                    .on("error", (err) => {
                        console.log(`  ⚠️ Complex filter failed for clip ${i}, retrying without image overlay...`);
                        // Fallback: render without image overlay
                        renderClipSimple(inputVideoPath, start, duration, moments, clipStartSec, subtitlePath, useASS, outputPath)
                            .then(resolve)
                            .catch(reject);
                    });
            });
        } else {
            // No image overlay — use simple videoFilters approach (faster, more reliable)
            await renderClipSimple(inputVideoPath, start, duration, moments, clipStartSec, subtitlePath, useASS, outputPath);
        }

        const imgLabel = imagePath ? " + 🖼️ image overlay" : "";
        console.log(`  ✅ Clip ${i} rendered (${moments.length} keyword moments${imgLabel})`);
    }

    console.log("🔹 Merging clips with premium cinematic transitions...");

    // ──────────────────────────────────────────────
    // 2️⃣ MERGE WITH PREMIUM TRANSITIONS
    // ──────────────────────────────────────────────

    const clipFiles = fs.readdirSync(clipsDir)
        .filter(f => f.endsWith(".mp4"))
        .sort();

    if (clipFiles.length === 0) {
        throw new Error("No clips generated.");
    }

    const mergedPath = path.join(outputDir, "merged.mp4");

    if (clipFiles.length === 1) {
        await fs.copy(path.join(clipsDir, clipFiles[0]), mergedPath);
    } else {
        const TRANSITION_DURATION = 0.7;
        const clipPaths = clipFiles.map(f => path.join(clipsDir, f));

        const durations = [];
        for (const cp of clipPaths) {
            durations.push(await getFileDuration(cp));
        }

        let filterParts = [];
        let currentVideoLabel = "[0:v]";
        let currentAudioLabel = "[0:a]";
        const transitionOffsets = []; // Track offsets for SFX

        for (let i = 1; i < clipPaths.length; i++) {
            let offset;
            if (i === 1) {
                offset = durations[0] - TRANSITION_DURATION;
            } else {
                let cumulative = durations[0];
                for (let j = 1; j < i; j++) {
                    cumulative += durations[j] - TRANSITION_DURATION;
                }
                offset = cumulative - TRANSITION_DURATION;
            }

            offset = Math.max(0, offset);
            transitionOffsets.push(offset * 1000); // Store in ms for adelay

            const outVideoLabel = (i < clipPaths.length - 1) ? `[v${i}]` : "[vout]";
            const outAudioLabel = (i < clipPaths.length - 1) ? `[a${i}]` : "[aout]";

            const transition = getTransitionConfig(i - 1);

            filterParts.push(
                `${currentVideoLabel}[${i}:v]xfade=transition=${transition.name}:duration=${TRANSITION_DURATION}:offset=${offset.toFixed(3)}${outVideoLabel}`
            );
            filterParts.push(
                `${currentAudioLabel}[${i}:a]acrossfade=d=${TRANSITION_DURATION}:c1=log:c2=log${outAudioLabel}`
            );

            currentVideoLabel = outVideoLabel;
            currentAudioLabel = outAudioLabel;
        }

        // ── SFX Mixing ──
        const sfxPath = path.join(uploadsDir, "sfx.mp3");
        const hasSFX = await fs.pathExists(sfxPath);

        if (hasSFX && transitionOffsets.length > 0) {
            const sfxIndex = clipPaths.length; // SFX is the Nth input (0-indexed)

            // 1. Split SFX into enough copies
            const numTransitions = transitionOffsets.length;
            const sfxLabels = Array.from({ length: numTransitions }, (_, i) => `[sfx${i}]`);
            filterParts.push(`[${sfxIndex}:a]asplit=${numTransitions}${sfxLabels.join("")}`);

            // 2. Delay each copy
            const delayedLabels = [];
            sfxLabels.forEach((label, i) => {
                const delay = transitionOffsets[i];
                const delayedLabel = `[sfx_delayed${i}]`;
                filterParts.push(`${label}adelay=${delay}${delayedLabel}`);
                delayedLabels.push(delayedLabel);
            });

            // 3. Mix all SFX copies
            filterParts.push(`${delayedLabels.join("")}amix=inputs=${numTransitions}[sfx_mixed]`);

            // 4. Mix SFX with main audio (reduce SFX volume slightly 0.6)
            filterParts.push(`[sfx_mixed]volume=0.6[sfx_final]`);
            filterParts.push(`[aout][sfx_final]amix=inputs=2:duration=first[aout_mixed]`);
        }

        await new Promise((resolve, reject) => {
            const cmd = ffmpeg();

            for (const cp of clipPaths) {
                cmd.input(cp);
            }

            if (hasSFX) cmd.input(sfxPath);

            // Handle map label
            const finalAudioLabel = (hasSFX && transitionOffsets.length > 0) ? "[aout_mixed]" : "[aout]";

            cmd.complexFilter(filterParts.join(";"))
                .outputOptions([
                    "-map [vout]",
                    `-map ${finalAudioLabel}`,
                    "-c:v libx264",
                    "-c:a aac",
                    "-preset slow",
                    "-crf 18",
                    "-pix_fmt yuv420p",
                    "-movflags +faststart"
                ])
                .save(mergedPath)
                .on("end", resolve)
                .on("error", reject);
        });
    }

    console.log("🔹 Applying professional audio mastering with background music...");

    // ──────────────────────────────────────────────
    // 3️⃣ PROFESSIONAL AUDIO MASTERING
    // ──────────────────────────────────────────────

    const finalReel = path.join(
        reelsDir,
        `reel_${Date.now()}.mp4`
    );

    const mergedDuration = await getFileDuration(mergedPath);
    const audioFilters = buildAudioMasteringFilters(mergedDuration);

    await new Promise((resolve, reject) => {
        ffmpeg()
            .input(mergedPath)
            .input(musicPath)
            .inputOptions("-stream_loop -1")
            .complexFilter(audioFilters)
            .outputOptions([
                "-map 0:v",
                "-map [aout]",
                "-c:v copy",
                "-c:a aac",
                "-b:a 192k",
                "-shortest"
            ])
            .save(finalReel)
            .on("end", resolve)
            .on("error", reject);
    });

    // Cleanup generated images
    // await cleanupImages();

    console.log("🎉 Final Cinematic Reel Created:", finalReel);

    return finalReel;
}

/**
 * Render a clip using simple videoFilters (no image overlay).
 * More reliable fallback that uses the simpler filter chain.
 */
async function renderClipSimple(inputVideoPath, start, duration, moments, clipStartSec, subtitlePath, useASS, outputPath) {
    const videoFilters = buildCinematicVideoFilters(duration, moments, clipStartSec);

    // Add subtitle filter
    if (subtitlePath) {
        const escaped = subtitlePath.replace(/\\/g, "/").replace(/:/g, "\\:");
        if (useASS) {
            videoFilters.push(`ass='${escaped}'`);
        } else {
            const style = "FontName=Arial,FontSize=14,PrimaryColour=&H00FFFFFF,Bold=1,BorderStyle=4,BackColour=&H96000000,Outline=0,Shadow=0,Alignment=2,MarginV=100,MarginL=50,MarginR=50";
            videoFilters.push(`subtitles='${escaped}':force_style='${style}'`);
        }
    }

    return new Promise((resolve, reject) => {
        ffmpeg(inputVideoPath)
            .setStartTime(start)
            .setDuration(duration)
            .videoFilters(videoFilters)
            .videoCodec("libx264")
            .audioCodec("aac")
            .outputOptions([
                "-preset slow",
                "-crf 18",
                "-pix_fmt yuv420p",
                "-r 30"
            ])
            .save(outputPath)
            .on("end", resolve)
            .on("error", reject);
    });
}

module.exports = { processVideo };