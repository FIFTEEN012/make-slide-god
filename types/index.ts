export type SlideType =
  | 'cover'       // Title slide — hero image, title + subtitle
  | 'section'     // Section divider — bold statement, minimal text
  | 'content'     // Standard — title + bullet list
  | 'quote'       // Pull quote — single large quote
  | 'statistic'   // Data callout — big number + context
  | 'steps'       // Process flow — numbered steps
  | 'comparison'  // Two-column A vs B
  | 'visual'      // Image-dominant, caption only
  | 'summary'     // Recap / key takeaways
  | 'quiz';       // MCQ question slide — A/B/C/D options

export interface SlideData {
  slideNumber: number;
  slideType: SlideType;
  title: string;
  bulletPoints: string[];
  speakerNotes: string;
  imagePrompt: string;
}

export interface PresentationTheme {
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
  visualStyle: string;
}

export interface PresentationPlan {
  presentationTitle: string;
  theme: PresentationTheme;
  slides: SlideData[];
}

export type SSEEvent =
  | { type: 'progress'; step: string; detail: string; percent: number }
  | { type: 'plan_ready'; plan: PresentationPlan }
  | {
      type: 'slide_ready';
      slideNumber: number;
      slideType: SlideType;
      title: string;
      bulletPoints: string[];
      imagePrompt: string;
      imageBase64: string;
      speakerNotes?: string;
    }
  | { type: 'complete'; pptxBase64: string; fileName: string; presentationTitle: string; visualStyle: string; actualSlideCount: number; imageQualityId: string }
  | { type: 'error'; message: string };

export interface PendingImageParams {
  imageModel: string;
}

export type PresentationType = 'general';

export type PlannerModel = 'gpt-5.5' | 'gpt-5' | 'gpt-4.1' | 'gpt-4o';

export type ImageModel = 'gpt-image-2';

export type ImageQuality = 'low';

export type RetryLevel = 'standard';

export type SlideCount = 'auto';

export interface GenerateRequest {
  prompt: string;
  languageModel?: PlannerModel;
  documentContext?: string;
}

export interface SlidePreview {
  slideNumber: number;
  slideType: SlideType;
  title: string;
  bulletPoints: string[];
  imagePrompt: string;
  imageBase64: string;
  speakerNotes?: string;
}

export interface ContextualSlideText {
  slideNumber: number;
  slideType: SlideType;
  title: string;
  bulletPoints: string[];
  speakerNotes?: string;
}

export type RegenerateSlideRequest =
  | {
      action?: 'regenerate-image';
      slideNumber: number;
      imagePrompt: string;
      imageModel: string;
      visualStyle: string;
      presentationTitle: string;
      slides: SlidePreview[];
    }
  | {
      action: 'insert-contextual';
      prompt: string;
      insertAfterSlideNumber: number;
      presentationTitle: string;
      visualStyle: string;
      languageModel: string;
      imageModel: string;
      slides: ContextualSlideText[];
    };

export interface ContextualInsertResponse {
  candidate: SlidePreview;
  insertAfterSlideNumber: number;
}

export interface ProgressStep {
  id: string;
  label: string;
  thaiLabel: string;
  detail?: string;
  status: 'pending' | 'active' | 'done';
}
