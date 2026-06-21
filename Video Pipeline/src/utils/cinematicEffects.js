/**
 * Cinematic Effects Helper
 * Pure utility — keyword detection + FFmpeg filter string builders.
 */

const EMOTION_KEYWORDS = new Set([
    "amazing", "incredible", "best", "love", "loved", "delicious",
    "recommend", "perfect", "wow", "unbelievable", "fantastic",
    "outstanding", "wonderful", "excellent", "superb", "phenomenal",
    "beautiful", "brilliant", "exceptional", "magnificent", "gorgeous",
    "favorite", "favourite", "obsessed", "insane", "fire", "blessed",
    "heavenly", "divine", "must-try", "must try", "top-notch", "top notch",
    "tasty", "delightful", "great"
]);

const ITEM_KEYWORDS = new Set([
    "pizza", "burger", "coffee", "tea", "food", "dish", "meal",
    "service", "staff", "taste", "ambience", "quality", "atmosphere",
    "restaurant", "cafe", "dessert", "drink", "cocktail", "steak",
    "sushi", "salad", "pasta", "chicken", "meat", "seafood",
    "menu", "portion", "price", "value", "interior", "decor",
    "plating", "presentation", "flavor", "flavour", "texture", "aroma",
    "shrikhand", "paneer", "biryani", "naan", "roti", "dosa",
    "samosa", "chaat", "lassi", "chai", "thali", "curry", "dal",
    "ice cream", "cake", "chocolate", "milkshake", "smoothie", "juice",
    "wine", "beer", "mocktail", "appetizer", "starter", "main course",
    "kulfi", "mango", "rose", "vanilla", "packaging", "delivery"
]);

function detectKeywordMoments(words) {
    if (!words || words.length === 0) return [];
    const moments = [];
    for (const w of words) {
        const clean = w.word.toLowerCase().replace(/[^a-z\s-]/g, "").trim();
        if (EMOTION_KEYWORDS.has(clean)) {
            moments.push({ word: w.word, start: w.start, end: w.end, type: "emotion" });
        } else if (ITEM_KEYWORDS.has(clean)) {
            moments.push({ word: w.word, start: w.start, end: w.end, type: "item" });
        }
    }
    return moments;
}

function isEmotionWord(word) {
    const clean = word.toLowerCase().replace(/[^a-z\s-]/g, "").trim();
    return EMOTION_KEYWORDS.has(clean);
}

function isItemWord(word) {
    const clean = word.toLowerCase().replace(/[^a-z\s-]/g, "").trim();
    return ITEM_KEYWORDS.has(clean);
}

// --- FFmpeg Filter Builders ---

function buildCinematicVideoFilters(duration, moments, clipStartSec) {
    const filters = [];
    filters.push("scale=1166:2074:force_original_aspect_ratio=increase");
    filters.push("crop=1080:1920");
    filters.push("eq=contrast=1.06:brightness=0.02:saturation=1.12");
    filters.push("colorbalance=rs=0.04:gs=0.01:bs=-0.03:rm=0.03:gm=0.01:bm=-0.02");
    filters.push("unsharp=3:3:0.4:3:3:0.0");
    filters.push("vignette=PI/5");

    for (const m of moments.filter(m => m.type === "emotion")) {
        const ls = Math.max(0, m.start - clipStartSec - 0.15).toFixed(3);
        const le = Math.min(duration, m.end - clipStartSec + 0.6).toFixed(3);
        filters.push(`eq=brightness=0.04:contrast=1.08:enable='between(t\\,${ls}\\,${le})'`);
    }

    for (const m of moments.filter(m => m.type === "item")) {
        const ls = Math.max(0, m.start - clipStartSec - 0.1).toFixed(3);
        const le = Math.min(duration, m.end - clipStartSec + 0.5).toFixed(3);
        filters.push(`eq=brightness=0.02:saturation=1.10:enable='between(t\\,${ls}\\,${le})'`);
    }

    return filters;
}

function getTransitionConfig(clipIndex) {
    const transitions = [
        { name: "fadeblack" },
        { name: "smoothleft" },
        { name: "smoothup" },
        { name: "circlecrop" },
        { name: "smoothright" },
        { name: "smoothdown" },
        { name: "fadegrays" },
    ];
    return transitions[clipIndex % transitions.length];
}

function buildAudioMasteringFilters(mergedDuration) {
    const fadeOutStart = Math.max(0, mergedDuration - 2.5);
    return [
        "[0:a]highpass=f=80,compand=attacks=0.05:decays=0.3:points=-80/-80|-45/-30|-27/-20|0/-10:gain=4,volume=1.4,dynaudnorm=p=0.85:s=5[voice]",
        `[1:a]volume=0.10,afade=t=in:st=0:d=2.0,afade=t=out:st=${fadeOutStart.toFixed(2)}:d=2.5,highpass=f=100[music]`,
        "[voice][music]amix=inputs=2:duration=first:dropout_transition=3:weights=1 0.35[aout]"
    ];
}

/**
 * Build complex filter for a clip WITH an image overlay.
 * Premium Instagram Reel Style: 500x350, top-right, clean pop-in.
 */
function buildClipComplexFilter(duration, moments, clipStartSec, imageOverlay, subtitlePath, isASS) {
    const parts = [];

    const videoChain = [
        "scale=1166:2074:force_original_aspect_ratio=increase",
        "crop=1080:1920",
        "eq=contrast=1.06:brightness=0.02:saturation=1.12",
        "colorbalance=rs=0.04:gs=0.01:bs=-0.03:rm=0.03:gm=0.01:bm=-0.02",
        "unsharp=3:3:0.4:3:3:0.0",
        "vignette=PI/5"
    ];

    for (const m of moments.filter(m => m.type === "emotion")) {
        const ls = Math.max(0, m.start - clipStartSec - 0.15).toFixed(3);
        const le = Math.min(duration, m.end - clipStartSec + 0.6).toFixed(3);
        videoChain.push(`eq=brightness=0.04:contrast=1.08:enable='between(t\\,${ls}\\,${le})'`);
    }
    for (const m of moments.filter(m => m.type === "item")) {
        const ls = Math.max(0, m.start - clipStartSec - 0.1).toFixed(3);
        const le = Math.min(duration, m.end - clipStartSec + 0.5).toFixed(3);
        videoChain.push(`eq=brightness=0.02:saturation=1.10:enable='between(t\\,${ls}\\,${le})'`);
    }

    parts.push("[0:v]" + videoChain.join(",") + "[vprocessed]");

    if (imageOverlay) {
        // 500x350 image, positioned top-right
        parts.push("[1:v]scale=500:350[imgready]");

        const st = imageOverlay.localStart.toFixed(3);
        const et = imageOverlay.localEnd.toFixed(3);

        // Position: top-right (x=550, y=60)
        parts.push(`[vprocessed][imgready]overlay=550:60:enable='between(t\\,${st}\\,${et})'[vwithimg]`);

        if (subtitlePath) {
            const escaped = subtitlePath.replace(/\\/g, "/").replace(/:/g, "\\:");
            if (isASS) parts.push("[vwithimg]ass='" + escaped + "'[vout]");
            else parts.push("[vwithimg]subtitles='" + escaped + "'[vout]");
        } else {
            parts.push("[vwithimg]null[vout]");
        }
    } else {
        if (subtitlePath) {
            const escaped = subtitlePath.replace(/\\/g, "/").replace(/:/g, "\\:");
            if (isASS) parts.push("[vprocessed]ass='" + escaped + "'[vout]");
            else parts.push("[vprocessed]subtitles='" + escaped + "'[vout]");
        } else {
            parts.push("[vprocessed]null[vout]");
        }
    }

    return parts.join(";");
}

module.exports = {
    EMOTION_KEYWORDS, ITEM_KEYWORDS,
    detectKeywordMoments, isEmotionWord, isItemWord,
    buildCinematicVideoFilters, getTransitionConfig,
    buildAudioMasteringFilters, buildClipComplexFilter
};
