import { createPartFromBase64, createPartFromUri, type Part } from '@google/genai';
import { runWithGeminiFallback } from './geminiRetry';
import { toTaiwanTraditional } from './zhConvert';

export const MAX_IMAGES_PER_MESSAGE = 3;
export const MAX_IMAGE_EDGE_PX = 1280;
export const IMAGE_JPEG_QUALITY = 0.8;
export const MAX_VIDEO_DURATION_SEC = 15;
export const VIDEO_DURATION_TOLERANCE_SEC = 0.6;
export const MAX_VIDEO_SIZE_BYTES = 30 * 1024 * 1024; // 30 MB hard safety cap for 15s phone video
export const INLINE_VIDEO_THRESHOLD_BYTES = 6 * 1024 * 1024; // <= 6 MB sent inline (zero remote storage)

export interface PendingMediaAttachment {
  id: string;
  kind: 'image' | 'video';
  file: File;
  previewUrl: string;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number;
}

export const formatFileSizeMB = (bytes: number): string => {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const revokeMediaPreviews = (items: PendingMediaAttachment[]): void => {
  for (const item of items) {
    try {
      URL.revokeObjectURL(item.previewUrl);
    } catch {
      // ignore revocation errors
    }
  }
};

export const probeVideoDurationSec = (file: File): Promise<number> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onerror = null;
      video.src = '';
      try {
        URL.revokeObjectURL(url);
      } catch {}
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('無法讀取影片長度，請確認檔案格式是否為常見的 MP4 / MOV / WebM。'));
    }, 6000);

    video.onloadedmetadata = () => {
      const dur = video.duration;
      cleanup();
      if (!Number.isFinite(dur) || dur <= 0) {
        reject(new Error('影片長度資訊異常，請重新選擇或另錄一段短影片。'));
        return;
      }
      resolve(dur);
    };

    video.onerror = () => {
      cleanup();
      reject(new Error('無法解碼這段影片，請確認檔案未損毀並使用 MP4 / MOV / WebM 格式。'));
    };

    video.src = url;
    try {
      // Explicit load() helps iOS Safari reliably fire loadedmetadata for local blob videos
      video.load();
    } catch {}
  });

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('讀取媒體檔案失敗'));
    reader.readAsDataURL(blob);
  });

const compressImageToInlinePart = async (file: File): Promise<Part> => {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('無法讀取圖片內容，請改選 JPG / PNG / WebP 格式。'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const scale = Math.min(1, MAX_IMAGE_EDGE_PX / Math.max(srcW, srcH, 1));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const rawBase64 = await blobToBase64(file);
      return createPartFromBase64(rawBase64, file.type || 'image/jpeg');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dstW, dstH);
    ctx.drawImage(img, 0, 0, dstW, dstH);

    const compressedBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', IMAGE_JPEG_QUALITY)
    );
    if (!compressedBlob) {
      const rawBase64 = await blobToBase64(file);
      return createPartFromBase64(rawBase64, file.type || 'image/jpeg');
    }
    const base64 = await blobToBase64(compressedBlob);
    return createPartFromBase64(base64, 'image/jpeg');
  } finally {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {}
  }
};

export const formatMediaSummaryTag = (attachments: PendingMediaAttachment[]): string => {
  const imageCount = attachments.filter((a) => a.kind === 'image').length;
  const video = attachments.find((a) => a.kind === 'video');
  const tags: string[] = [];
  if (imageCount > 0) {
    tags.push(`📎 [已分析 ${imageCount} 張照片，未儲存原檔]`);
  }
  if (video) {
    const secs = video.durationSec ? `${Math.round(video.durationSec)} 秒，` : '';
    tags.push(`🎬 [已分析 1 段短影片（${secs}含聲音），原檔已釋放]`);
  }
  return tags.join(' ');
};

export const buildDefaultMediaPrompt = (attachments: PendingMediaAttachment[]): string => {
  const hasVideo = attachments.some((a) => a.kind === 'video');
  const hasImage = attachments.some((a) => a.kind === 'image');
  if (hasVideo) {
    return '請仔細分析這段短影片的畫面與聲音（若有說話、提示音或異常聲響請一併說明），用繁體中文重點整理給我。';
  }
  if (hasImage) {
    return attachments.length > 1
      ? '請仔細分析這幾張照片的重點內容，用繁體中文條理清楚地說明給我。'
      : '請仔細分析這張照片的重點內容，用繁體中文親切清楚地說明給我。';
  }
  return '';
};

const MEDIA_ANALYSIS_GUARDRAIL = `
## 【照片／短影片即時分析準則】
- 這些照片或短影片僅用於當下分析，**不會儲存在使用者本機**；你整理出的文字回答將會保留在對話紀錄中供後續記憶參考，因此請把**關鍵資訊（名稱、重點、日期、步驟、數字、聽到的聲音摘要）**清楚寫成文字。
- 若分析的是**短影片**：請同時結合「畫面變化」與「音訊內容（說話、警示音、異音或環境聲）」，若影片沒有明顯聲音也請簡短註明。
- 若內容涉及**藥袋、處方籤、保健品、身體症狀／傷口**：請僅提供重點整理與日常參考，務必提醒對方「核對醫囑或洽詢醫師／藥師」，絕不可取代醫療診斷。
- 若內容涉及**瓦斯爐具、電器焦味、漏電燈號或危險故障**：請優先提醒安全第一，並建議關閉電源／氣源或請專業人員檢修。`;

export interface AnalyzeMediaResult {
  reply: string;
  usedFilesApi: boolean;
  remoteDeleted: boolean;
}

export const analyzeEphemeralMediaWithGemini = async (params: {
  rawKeys: string;
  primaryModel?: string;
  systemInstruction: string;
  history: Array<{ role: 'user' | 'model'; parts: Part[] }>;
  userPrompt: string;
  attachments: PendingMediaAttachment[];
  onStatus?: (statusText: string) => void;
}): Promise<AnalyzeMediaResult> => {
  const { rawKeys, primaryModel, systemInstruction, history, userPrompt, attachments, onStatus } = params;

  // Prepare image inline parts once in memory (reusable across fallback models)
  const imageItems = attachments.filter((a) => a.kind === 'image');
  const videoItem = attachments.find((a) => a.kind === 'video');

  if (imageItems.length > 0) {
    onStatus?.(`📷 正在壓縮並讀取 ${imageItems.length} 張照片...`);
  }
  const imageParts: Part[] = [];
  for (const img of imageItems) {
    imageParts.push(await compressImageToInlinePart(img.file));
  }

  // Small videos (<= 6 MB) are encoded inline once so ZERO remote file object is created!
  let inlineVideoPart: Part | null = null;
  if (videoItem && videoItem.sizeBytes <= INLINE_VIDEO_THRESHOLD_BYTES) {
    onStatus?.('🎬 正在準備短影片與聲音內容（不落地儲存）...');
    const base64 = await blobToBase64(videoItem.file);
    inlineVideoPart = createPartFromBase64(base64, videoItem.mimeType || 'video/mp4');
  }

  const effectiveSystemInstruction = `${systemInstruction}\n${MEDIA_ANALYSIS_GUARDRAIL}`;

  return runWithGeminiFallback({
    rawKeys,
    primaryModel,
    actionLabel: '媒體分析失敗',
    task: async (ai, _key, modelName) => {
      const userParts: Part[] = [...imageParts];
      let uploadedFileName: string | null = null;
      let usedFilesApi = false;
      let remoteDeleted = false;

      try {
        if (videoItem) {
          if (inlineVideoPart) {
            userParts.push(inlineVideoPart);
          } else {
            usedFilesApi = true;
            onStatus?.(`🎬 正在上傳短影片（${formatFileSizeMB(videoItem.sizeBytes)}，含聲音）至 Gemini 進行暫時分析...`);
            const uploaded = await ai.files.upload({
              file: videoItem.file,
              config: {
                mimeType: videoItem.mimeType || 'video/mp4',
                displayName: `xiaojiaren-temp-${Date.now()}`,
              },
            });
            uploadedFileName = uploaded.name || null;

            let fileMeta = uploaded;
            let attempts = 0;
            while (fileMeta.state === 'PROCESSING' && attempts < 40) {
              attempts += 1;
              onStatus?.(`⏳ AI 正在處理影片畫面與聲音...（${attempts * 1.5} 秒）`);
              await new Promise((r) => setTimeout(r, 1500));
              if (!fileMeta.name) break;
              fileMeta = await ai.files.get({ name: fileMeta.name });
            }

            if (fileMeta.state === 'FAILED') {
              throw new Error('Google Gemini 無法解析這段影片，請確認格式為 MP4 / MOV / WebM 後再試。');
            }
            if (fileMeta.state === 'PROCESSING') {
              throw new Error('影片處理逾時，請試著錄製更短或解析度較低的影片再試。');
            }
            if (!fileMeta.uri) {
              throw new Error('影片上傳成功但未取得分析位址，請稍後再試。');
            }
            userParts.push(createPartFromUri(fileMeta.uri, fileMeta.mimeType || videoItem.mimeType || 'video/mp4'));
          }
        }

        onStatus?.(videoItem ? '🔍 正在分析畫面與聲音內容...' : '🔍 正在仔細分析照片內容...');
        userParts.push({ text: userPrompt });

        const response = await ai.models.generateContent({
          model: modelName,
          config: {
            systemInstruction: effectiveSystemInstruction,
          },
          contents: [
            ...history,
            { role: 'user', parts: userParts },
          ],
        });

        const text = response.text?.trim();
        if (!text) {
          throw new Error('AI 沒有回傳分析結果，請稍後再試一次。');
        }

        if (uploadedFileName) {
          try {
            await ai.files.delete({ name: uploadedFileName });
            remoteDeleted = true;
            uploadedFileName = null;
          } catch (delErr) {
            console.warn('[EphemeralMedia] Failed to immediately delete remote temp video:', delErr);
          }
        }

        return {
          reply: toTaiwanTraditional(text),
          usedFilesApi,
          remoteDeleted: !usedFilesApi || remoteDeleted,
        };
      } finally {
        if (uploadedFileName) {
          try {
            await ai.files.delete({ name: uploadedFileName });
          } catch (delErr) {
            console.warn('[EphemeralMedia] Cleanup delete failed:', delErr);
          }
        }
      }
    },
  });
};
