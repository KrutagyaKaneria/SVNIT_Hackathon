const ai = require("../config/gemini");

async function selectPositiveSegments(segments) {

  const transcript = segments.map(
    s => `[${s.start} - ${s.end}] ${s.text}`
  ).join("\n");

  const MAX_RETRIES = 3;
  let response;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `
You are a professional short-form video editor creating a 30–40 second Instagram testimonial reel.

The transcript below contains timestamped segments. Each line is:
[start_seconds - end_seconds] spoken text

Your task:

1. Select ONLY complete customer response blocks that are POSITIVE testimonials.
2. Ignore AI questions, interviewer prompts, silence, or hesitation ("um", "uh", etc.).
3. **CRITICAL: Never cut in the middle of a word or sentence.**
   - Each clip MUST start at the very beginning of a sentence.
   - Each clip MUST end AFTER the final word of the sentence has fully finished being spoken.
   - If a positive statement spans multiple transcript segments, MERGE them into one clip.
   - Always extend the "end" timestamp to include the full final word — add 0.5 seconds of padding AFTER the last word ends.
   - Add 0.15 seconds of padding BEFORE the first word starts.
4. Merge consecutive positive sentences into one clip if they form a coherent thought.
5. Prefer emotionally expressive language like:
   "amazing", "best", "loved", "fantastic", "highly recommend", "outstanding", "super fast", "perfect", "great experience".
6. Ensure the reel:
   - Starts with a strong hook.
   - Includes a strong middle statement.
   - Ends with a powerful recommendation or conclusion.
7. Avoid selecting multiple clips that say the same thing.
8. Each clip should be 6–15 seconds long.
9. Total selected duration should be around 30–40 seconds.
10. The "text" field must contain the EXACT full sentence(s) spoken in that time range — do NOT paraphrase or truncate.

Return ONLY valid JSON in this exact format (no markdown, no explanation):

{
  "clips": [
    { "start": number, "end": number, "text": "The exact full sentence(s) spoken in this clip." }
  ]
}

Transcript:
${transcript}
`
              }
            ]
          }
        ]
      });
      break; // Success — exit retry loop
    } catch (err) {
      const isRateLimit = err?.status === 429 || err?.error?.code === 429 ||
        (err?.message && err.message.includes("429"));

      if (isRateLimit && attempt < MAX_RETRIES) {
        const waitSec = 30 * attempt;
        console.log(`⏳ Gemini rate limit hit. Retrying in ${waitSec}s... (attempt ${attempt}/${MAX_RETRIES})`);
        await new Promise(r => setTimeout(r, waitSec * 1000));
      } else {
        throw err;
      }
    }
  }

  let text = response.text;
  text = text.replace(/```json|```/g, "").trim();

  const parsed = JSON.parse(text);

  // Post-process: ensure padding, clean timestamps, and attach word-level data
  return parsed.clips.map(clip => {
    const clipStart = Math.max(0, clip.start - 0.15);
    const clipEnd = clip.end + 0.5;

    // Collect word timestamps from source segments that fall within this clip's range
    const words = [];
    for (const seg of segments) {
      if (seg.words && Array.isArray(seg.words)) {
        for (const w of seg.words) {
          if (w.start >= clip.start - 0.3 && w.end <= clipEnd + 0.3) {
            words.push({ word: w.word, start: w.start, end: w.end });
          }
        }
      }
    }

    return { start: clipStart, end: clipEnd, text: clip.text || "", words };
  });
}

module.exports = { selectPositiveSegments };