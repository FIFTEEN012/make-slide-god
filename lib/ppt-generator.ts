import PptxGenJS from 'pptxgenjs';

// LAYOUT_WIDE = 13.333 x 7.5 inches (16:9)
const SLIDE_W = 13.333;
const SLIDE_H = 7.5;

export type PptxOutput = Buffer | Uint8Array | ArrayBuffer | Blob;

export interface SlideImageData {
  imageBase64: string;
  speakerNotes?: string;
}

export interface SlideWithText {
  imageBase64: string;
  slideType?: string;   // optional — drives type-aware text rendering
  title: string;
  bulletPoints: string[];
  speakerNotes?: string;
}

function initPptx(presentationTitle: string): PptxGenJS {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = presentationTitle;
  pptx.subject = 'AI Generated Educational Presentation';
  pptx.author = 'AI Slide Generator';
  return pptx;
}

/** Image-only PPTX (no text overlay). Used when slides have no editable text. */
export async function buildPptx(
  presentationTitle: string,
  slides: SlideImageData[],
): Promise<PptxOutput> {
  const pptx = initPptx(presentationTitle);

  for (const slide of slides) {
    const pptxSlide = pptx.addSlide();

    if (slide.imageBase64) {
      pptxSlide.addImage({
        data: `data:image/png;base64,${slide.imageBase64}`,
        x: 0, y: 0, w: SLIDE_W, h: SLIDE_H,
        sizing: { type: 'cover', w: SLIDE_W, h: SLIDE_H },
      });
    } else {
      pptxSlide.background = { color: '1E3A8A' };
    }

    if (slide.speakerNotes) {
      pptxSlide.addNotes(slide.speakerNotes);
    }
  }

  return (await pptx.write({ outputType: 'nodebuffer' })) as PptxOutput;
}

/**
 * Builds PPTX with editable text overlays (title + bullets) layered on top of slide images.
 * Text rendering is tailored to each slide's slideType:
 *   - cover / section / visual → title only (no bullet overlay)
 *   - quote                    → single large italic text
 *   - statistic                → large number + small context line
 *   - content / steps / comparison / summary → title + bullet list
 */
export async function buildPptxWithText(
  presentationTitle: string,
  slides: SlideWithText[],
): Promise<PptxOutput> {
  const pptx = initPptx(presentationTitle);

  for (const slide of slides) {
    const pptxSlide = pptx.addSlide();
    const type = slide.slideType ?? 'content';

    // ── Background image ───────────────────────────────────────────────────────
    if (slide.imageBase64) {
      pptxSlide.addImage({
        data: `data:image/png;base64,${slide.imageBase64}`,
        x: 0, y: 0, w: SLIDE_W, h: SLIDE_H,
        sizing: { type: 'cover', w: SLIDE_W, h: SLIDE_H },
      });
    } else {
      pptxSlide.background = { color: '1E3A8A' };
    }

    // ── Text overlay bar (bottom panel) ────────────────────────────────────────
    // Height adapts: minimal types get a slimmer bar
    const isMinimal = type === 'cover' || type === 'section' || type === 'visual';
    const barH = isMinimal ? 1.2 : 2.3;
    const barY = SLIDE_H - barH;

    pptxSlide.addShape('rect', {
      x: 0, y: barY, w: SLIDE_W, h: barH,
      fill: { color: '000000', transparency: 30 },
      line: { width: 0 },
    });

    // ── Title ──────────────────────────────────────────────────────────────────
    if (slide.title) {
      const titleY = barY + 0.1;
      const titleH = isMinimal ? barH - 0.2 : 0.8;
      pptxSlide.addText(slide.title, {
        x: 0.3, y: titleY, w: SLIDE_W - 0.6, h: titleH,
        fontSize: isMinimal ? 24 : 20,
        bold: true,
        color: 'FFFFFF',
        fontFace: 'Calibri',
        wrap: true,
        valign: 'middle',
      });
    }

    // ── Body text (type-aware) ─────────────────────────────────────────────────
    if (!isMinimal && slide.bulletPoints?.length) {
      if (type === 'quote') {
        // Single large italic quote
        const quoteText = slide.bulletPoints[0] ?? '';
        pptxSlide.addText(quoteText, {
          x: 0.3, y: SLIDE_H - 1.45, w: SLIDE_W - 0.6, h: 1.3,
          fontSize: 14,
          italic: true,
          color: 'F0E6D3',
          fontFace: 'Calibri',
          wrap: true,
          valign: 'top',
        });
      } else if (type === 'statistic') {
        // First bullet = large number, second = small context
        const [statNum, statCtx] = slide.bulletPoints;
        if (statNum) {
          pptxSlide.addText(statNum, {
            x: 0.3, y: SLIDE_H - 1.55, w: 4, h: 0.85,
            fontSize: 32, bold: true, color: 'FFD580',
            fontFace: 'Calibri', wrap: false, valign: 'middle',
          });
        }
        if (statCtx) {
          pptxSlide.addText(statCtx, {
            x: 0.3, y: SLIDE_H - 0.75, w: SLIDE_W - 0.6, h: 0.6,
            fontSize: 11, color: 'DDDDDD',
            fontFace: 'Calibri', wrap: true, valign: 'top',
          });
        }
      } else {
        // Default: content / steps / comparison / summary — bullet list
        pptxSlide.addText(
          slide.bulletPoints.map((b) => `• ${b}`).join('\n'),
          {
            x: 0.3, y: SLIDE_H - 1.45, w: SLIDE_W - 0.6, h: 1.35,
            fontSize: 11, color: 'E0E0E0',
            fontFace: 'Calibri', wrap: true, valign: 'top',
          },
        );
      }
    }

    // ── Speaker notes ──────────────────────────────────────────────────────────
    if (slide.speakerNotes) {
      pptxSlide.addNotes(slide.speakerNotes);
    }
  }

  return (await pptx.write({ outputType: 'nodebuffer' })) as PptxOutput;
}
