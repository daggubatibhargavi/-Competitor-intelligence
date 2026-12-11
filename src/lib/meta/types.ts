export type MetaAd = {
  imageDescription?: string;
  creative?: string;
  libraryId: string;
  advertiser: string;
  advertiserUrl?: string;
  adUrl: string;
  copy: string;
  startedRunning?: string;
  destinationUrl?: string;
  callToAction?: string;
  evidence: string;
};
export type AdRelationship = {
  scoreMax?: number;
  criteria?: Record<"offer" | "message" | "visual" | "cta" | "brand", {points: number | null; max: number; reason: string}>;
  websiteSubject?: string;
  adSubject?: string;
  subjectMatch?: "same" | "partial" | "different" | "uncertain";
  score?: number;
  scoreBreakdown?: { products: number; needs: number; context: number };
  scoreVersion?: string;
  category: "direct" | "indirect" | "unrelated" | "own_brand" | "insufficient";
  confidence: "high" | "medium" | "low";
  reason: string;
  websiteQuote?: string;
  adQuote?: string;
  analyzedAt: string;
};
export type AdCapture = {
  id: string; company: string; country: string; url: string; status: string;
  capturedAt: string; evidence: string; ads: MetaAd[]; screenshot?: string;
  advertiserPages: string[]; destinationDomains: string[];
  identityStatus: string; note: string;
};
export type CaptureSummary = Pick<AdCapture, "id" | "company" | "country" | "status" | "capturedAt" | "screenshot"> & { adCount: number };
