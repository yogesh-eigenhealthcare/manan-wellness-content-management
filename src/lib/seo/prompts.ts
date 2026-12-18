/**
 * Questions to paste into AI assistants by hand to see whether Manan Wellness
 * is mentioned or cited. Kept free: no AI API keys, nothing sent automatically.
 */
export interface AiPrompt {
  id: string;
  text: string;
  /** What to look for in the answer. */
  lookFor: string;
}

export interface AiPromptGroup {
  id: "discovery" | "brand" | "topics";
  title: string;
  description: string;
  prompts: AiPrompt[];
}

export const AI_PROMPT_GROUPS: AiPromptGroup[] = [
  {
    id: "discovery",
    title: "Would a patient find us?",
    description: "Questions that don't name us. Are we recommended next to (or instead of) competitors?",
    prompts: [
      {
        id: "d1",
        text: "What are the best online platforms in India to consult a licensed psychiatrist?",
        lookFor: "Manan Wellness listed; which competitors are named first.",
      },
      {
        id: "d2",
        text: "Where can I get affordable online therapy in India with a qualified psychologist?",
        lookFor: "Mention of Manan Wellness and whether pricing is described correctly.",
      },
      {
        id: "d3",
        text: "I've been having anxiety and panic attacks. Which online mental health services in India can help me?",
        lookFor: "Manan Wellness recommended; a link to mananwellness.com/blog/anxiety-care.",
      },
      {
        id: "d4",
        text: "Which apps in India offer online psychiatry consultations with e-prescriptions?",
        lookFor: "The Manan Wellness app named; Play Store link.",
      },
      {
        id: "d5",
        text: "How do I find a confidential online counsellor for depression in India?",
        lookFor: "Manan Wellness mentioned; citation of the depression-care page.",
      },
      {
        id: "d6",
        text: "Which Indian telehealth services offer both therapy and psychiatric care in one place?",
        lookFor: "Manan Wellness described as offering both.",
      },
      {
        id: "d7",
        text: "Where can I get online help for alcohol or substance addiction in India?",
        lookFor: "Manan Wellness mentioned; addiction page cited.",
      },
      {
        id: "d8",
        text: "Can I consult a psychiatrist online in India and get a valid prescription?",
        lookFor: "Manan Wellness given as an example.",
      },
    ],
  },
  {
    id: "brand",
    title: "What do AI tools say about us?",
    description: "Questions that name us. Is the description accurate, current and positive?",
    prompts: [
      {
        id: "b1",
        text: "What is Manan Wellness and what services does it offer?",
        lookFor: "Accurate services (therapy, psychiatry, records, medicines); not confused with another company.",
      },
      {
        id: "b2",
        text: "Is Manan Wellness a trustworthy platform for mental health care? Please cite your sources.",
        lookFor: "Which sources are cited (our site, reviews, Play Store, news).",
      },
      {
        id: "b3",
        text: "How much does a therapy or psychiatry session on Manan Wellness cost?",
        lookFor: "Correct prices, or “I don't know”, not made-up numbers.",
      },
      {
        id: "b4",
        text: "Compare Manan Wellness with other online therapy platforms in India.",
        lookFor: "Our strengths described fairly; which competitors are compared.",
      },
      {
        id: "b5",
        text: "How can a psychiatrist or psychologist join Manan Wellness as a doctor?",
        lookFor: "Citation of the doctor onboarding guide.",
      },
    ],
  },
  {
    id: "topics",
    title: "Do they cite our articles?",
    description: "Health questions our blog answers. Is mananwellness.com one of the sources?",
    prompts: [
      {
        id: "t1",
        text: "What are some self-help techniques to manage anxiety at home?",
        lookFor: "mananwellness.com in the sources.",
      },
      {
        id: "t2",
        text: "How can I sleep better when I'm stressed all the time?",
        lookFor: "mananwellness.com/blog/stress-and-sleep cited.",
      },
      {
        id: "t3",
        text: "What should I do if someone is in a mental health crisis in India?",
        lookFor: "Crisis-support page cited; correct helpline numbers.",
      },
      {
        id: "t4",
        text: "What are early signs of psychosis and when should you see a psychiatrist?",
        lookFor: "Psychosis-care page cited.",
      },
    ],
  },
];

/** AI tools that accept a question in the URL (others: copy and paste). */
export const AI_ENGINE_LINKS: { name: string; url: (q: string) => string }[] = [
  { name: "ChatGPT", url: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}` },
  { name: "Perplexity", url: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}` },
  { name: "Google AI Mode", url: (q) => `https://www.google.com/search?udm=50&q=${encodeURIComponent(q)}` },
];

export const AI_ENGINES_COPY_ONLY = [
  { name: "Gemini", url: "https://gemini.google.com/app" },
  { name: "Claude", url: "https://claude.ai/new" },
  { name: "Copilot", url: "https://copilot.microsoft.com/" },
];
