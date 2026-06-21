/**
 * Generate the initial interview context and first question from a business prompt.
 * Using native fetch to call Groq (OpenAI-compatible) to avoid SDK fallback issues.
 */
async function generateInterviewContext(businessPrompt) {
    const apiKey = process.env.GROQ_API_KEY || process.env.XAI_API_KEY;
    const baseUrl = "https://api.groq.com/openai/v1/chat/completions";
    const model = "llama-3.3-70b-versatile";

    const prompt = `You are an expert testimonial interviewer. Your goal is to collect high-quality, specific evidence of a business's value.

Business Context:
"${businessPrompt}"

Generate a JSON response with exactly these two fields:
1. "context" - A clear, professional summary of the business's core offering (1 sentence).
2. "firstQuestion" - A high-level opening question about the customer's overall experience with the product or service. Avoid cliches like "How are you feeling?".

Respond ONLY with valid JSON.`;

    const response = await fetch(baseUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model,
            messages: [{ role: "user", content: prompt }],
            response_format: { type: "json_object" },
        }),
    });

    if (!response.ok) {
        const err = await response.text();
        throw new Error(`LLM Error (${response.status}): ${err}`);
    }

    const data = await response.json();
    return JSON.parse(data.choices[0].message.content);
}

/**
 * Generate the next interview question based on conversation context.
 */
async function generateNextQuestion(contextSummary, fullTranscript, lastAnswer) {
    const apiKey = process.env.GROQ_API_KEY || process.env.XAI_API_KEY;
    const baseUrl = "https://api.groq.com/openai/v1/chat/completions";
    const model = "llama-3.3-70b-versatile";

    const prompt = `You are conducting a video testimonial interview. 

Business Context:
${contextSummary}

Previous Conversation:
${fullTranscript}

Latest User Answer:
"${lastAnswer}"

STRICT GUIDELINES for the "nextQuestion":
1. NO REPETITION: Do not ask about things already discussed or mentioned in the transcript.
2. NO CLICHES: Avoid questions about "emotions," "feelings," or "happiness." 
3. FOCUS ON SUBSTANCE: Ask about specific features, service quality, reliability, or specific results achieved.
4. TONE BRANCHING:
   - If the user is praiseful: Ask "Why specifically?" or "What one feature stood out most?" or "How does this compare to others?".
   - If the user mentions a pain point or is critical: Ask for a specific suggestion on how the service/product could be improved.
5. DIVERSIFY INTENT: If the previous question was about "Quality", ask about "Value", "Speed", "Customer Support", or "Future Use".
6. EARLY EXIT DETECTION: If the user says "that's it", "nothing else", "I'm done", or appears frustrated/disappointed (e.g. "it was bad", "not worth it" without elaboration), set "shouldEnd" to true and keep "nextQuestion" as an empty string.

Respond ONLY with valid JSON: { "nextQuestion": "...", "shouldEnd": true/false }`;

    const response = await fetch(baseUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
            model,
            messages: [{ role: "user", content: prompt }],
            response_format: { type: "json_object" },
        }),
    });

    if (!response.ok) {
        const err = await response.text();
        throw new Error(`LLM Error (${response.status}): ${err}`);
    }

    const data = await response.json();
    return JSON.parse(data.choices[0].message.content);
}

module.exports = { generateInterviewContext, generateNextQuestion };
