import { getCandidateProfile, getJobDetails } from "./seed";
import type { CandidateApplication, Job } from "./types";

const STOP_WORDS = new Set([
  "about", "across", "with", "that", "this", "from", "into", "your", "their", "them", "they", "will", "have", "using",
  "work", "working", "team", "teams", "role", "clear", "strong", "experience", "skills", "related", "other", "such",
  "good", "well", "more", "than", "each", "when", "what", "where", "which", "while", "make", "help", "like", "also",
  "show", "showing", "examples", "simple", "every", "comfort", "through", "people", "candidate",
]);

const MAX_KEYWORDS = 25;

function keywords(text: string) {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9+#]+/)
      .filter((word) => word.length >= 4 && !STOP_WORDS.has(word))
  );
}

export interface FitResult {
  score: number;
  matched: string[];
}

/**
 * Demo Top-fits ranking: compares the job's title, description, duties and requirements
 * with what the candidate submitted, and rewards a complete application.
 */
export function scoreCandidateFit(candidate: CandidateApplication, job: Job): FitResult {
  const details = getJobDetails(job);
  const jobWords = [...keywords([job.title, job.department, job.description, ...details.duties, ...details.requirements].join(" "))]
    .slice(0, MAX_KEYWORDS * 2);

  const sampleProfile = candidate.cvFileName ? null : getCandidateProfile(candidate, job);
  const candidateWords = keywords([
    candidate.cv,
    candidate.answer,
    candidate.coverLetter ?? "",
    sampleProfile ? [sampleProfile.summary, ...sampleProfile.skills].join(" ") : "",
  ].join(" "));

  const matched = jobWords.filter((word) => candidateWords.has(word));
  const coverage = Math.min(1, matched.length / Math.min(MAX_KEYWORDS, Math.max(jobWords.length, 1)) * 2);

  let score = Math.round(coverage * 70);
  if (candidate.cvFileData || candidate.cv.trim().length >= 40) score += 10;
  if (candidate.answer.trim().length >= 40) score += 10;
  if (candidate.coverLetter?.trim() || candidate.coverLetterFileData) score += 10;

  return { score: Math.max(0, Math.min(100, score)), matched: matched.slice(0, 5) };
}

export function fitLabel(score: number) {
  if (score >= 75) return "Top fit";
  if (score >= 50) return "Good fit";
  return "Low fit";
}
