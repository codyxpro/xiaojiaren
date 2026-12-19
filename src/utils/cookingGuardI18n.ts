export type CookingLanguage = 'zh-TW' | 'id' | 'vi' | 'fil-PH' | 'en' | 'th';

export interface CookingLanguageMeta {
  code: CookingLanguage;
  nativeLabel: string;
  flag: string;
  bcp47: string;
  speechRecognitionLang: string;
}

export const COOKING_LANGUAGES: readonly CookingLanguageMeta[] = [
  { code: 'zh-TW', nativeLabel: '繁體中文', flag: '🇹🇼', bcp47: 'zh-TW', speechRecognitionLang: 'zh-TW' },
  { code: 'id', nativeLabel: 'Bahasa Indonesia', flag: '🇮🇩', bcp47: 'id', speechRecognitionLang: 'id-ID' },
  { code: 'vi', nativeLabel: 'Tiếng Việt', flag: '🇻🇳', bcp47: 'vi', speechRecognitionLang: 'vi-VN' },
  { code: 'fil-PH', nativeLabel: 'Filipino', flag: '🇵🇭', bcp47: 'fil', speechRecognitionLang: 'fil-PH' },
  { code: 'en', nativeLabel: 'English', flag: '🇺🇸', bcp47: 'en', speechRecognitionLang: 'en-US' },
  { code: 'th', nativeLabel: 'ไทย', flag: '🇹🇭', bcp47: 'th', speechRecognitionLang: 'th-TH' },
] as const;

export const getCookingLanguageMeta = (code: CookingLanguage): CookingLanguageMeta =>
  COOKING_LANGUAGES.find((l) => l.code === code) || COOKING_LANGUAGES[0];

export interface CookingTranslations {
  title: string;
  subtitle: string;
  homeBtn: string;
  settingsBtn: string;
  backBtn: string;
  presets: { soup: string; stew: string; boil: string; fry: string };
  step1: string;
  step2: string;
  minutesUnit: string;
  startBtn: string;
  runningTitle: string;
  elapsed: (t: string) => string;
  remainingLabel: string;
  confirmOffBtn: string;
  extend5Btn: string;
  dimModeBtn: string;
  dimWakeHint: string;
  midwayHint: (m: number) => string;
  gpsLabel: string;
  gpsReady: string;
  gpsMoved: string;
  gpsOff: string;
  voiceDismissLabel: string;
  voiceListening: string;
  voicePausedByChat: string;
  alarmBannerTimeout: string;
  alarmBannerMoved: string;
  alarmBannerOverheat: string;
  alarmBannerGas: string;
  alarmBannerNoMotion: string;
  safetyDisclaimer: string;
  doneMessage: string;
  scripts: {
    timeout: (caller: string, task: string, mins: number) => string;
    moved: (caller: string, task: string) => string;
    midway: (caller: string, task: string, leftMins: number) => string;
    overheat: (caller: string, task: string) => string;
    gas: (caller: string) => string;
    noMotion: (caller: string, task: string) => string;
    dismiss: (caller: string) => string;
    preview: (caller: string) => string;
  };
  settings: {
    heading: string;
    isolatedHint: string;
    languageLabel: string;
    apiKeySection: string;
    shareKeyLabel: string;
    shareKeyHint: string;
    ownApiKeyLabel: string;
    voiceSection: string;
    callerLabel: string;
    callerPlaceholder: string;
    previewVoiceBtn: string;
    customVoiceTitle: string;
    customVoiceHint: string;
    slotLabels: { timeout: string; moved: string; midway: string; dismiss: string };
    recordBtn: string;
    stopRecordBtn: string;
    uploadBtn: string;
    playBtn: string;
    deleteBtn: string;
    taskPresetsTitle: string;
    guardOptionsTitle: string;
    autoDimTitle: string;
    autoDimOff: string;
    autoDimSec: (s: number) => string;
    midwayEnable: string;
    movementEnable: string;
    distanceLabel: string;
    voiceDismissEnable: string;
    sensorTitle: string;
    sensorHint: string;
    sensorTransportLabel: string;
    sensorWssPlaceholder: string;
    sensorTokenPlaceholder: string;
    sensorCopySample: string;
    sensorCopied: string;
    sensorSimTitle: string;
    simStoveOn: string;
    simNoMotion: string;
    simOverheat: string;
    simGas: string;
    simStoveOff: string;
  };
  dismissKeywords: string[];
  echoKeywords: string[];
}

export const COOKING_TRANSLATIONS: Record<CookingLanguage, CookingTranslations> = {
  'zh-TW': {
    title: '小灶神',
    subtitle: '煮食看火守護・獨立設定・六語系・家人錄音・GPS',
    homeBtn: '回首頁',
    settingsBtn: '小灶神設定',
    backBtn: '返回小灶神',
    presets: { soup: '煮湯 / 熱菜', stew: '燉煮 / 滷味', boil: '燒開水', fry: '煎煮 / 炒菜' },
    step1: '1. 選擇煮食項目',
    step2: '2. 設定守護時間',
    minutesUnit: '分鐘',
    startBtn: '啟動小灶神',
    runningTitle: '小灶神守護中',
    elapsed: (t) => `已進行 ${t}`,
    remainingLabel: '剩餘時間',
    confirmOffBtn: '我已關火・解除守護',
    extend5Btn: '+5 分鐘',
    dimModeBtn: '微暗省電模式',
    dimWakeHint: '輕點螢幕任何位置即可喚醒畫面',
    midwayHint: (m) => `每 ${m} 分鐘溫馨提醒`,
    gpsLabel: '離家移動守護',
    gpsReady: 'GPS 定位守護中',
    gpsMoved: '偵測到已離開廚房範圍！',
    gpsOff: '未開啟 GPS 移動守護',
    voiceDismissLabel: '免動手語音喊停',
    voiceListening: '語音待機中（說「關火了」）',
    voicePausedByChat: '小家人通話中，語音喊停暫停',
    alarmBannerTimeout: '時間到了！請立刻確認爐火是否已關！',
    alarmBannerMoved: '偵測到您已離開廚房／住家，請立刻確認爐火！',
    alarmBannerOverheat: '⚠️ 感測器偵測到高溫／疑似乾燒！請立刻檢查爐火！',
    alarmBannerGas: '🚨 感測器偵測到瓦斯／煙霧異常！請立刻關閉氣源並通風！',
    alarmBannerNoMotion: '廚房偵測無人停留，請確認是否已關火！',
    safetyDisclaimer: '貼心提醒：手機鎖屏或省電模式可能暫停提醒，本功能為輔助工具，不可取代實體定時器與瓦斯安全閥。',
    doneMessage: '✅ 已確認關火，辛苦了！祝您用餐愉快。',
    scripts: {
      timeout: (c, t, m) => `${c}，提醒您，${t}已經煮了 ${m} 分鐘，時間到了，記得去看看並關火喔！`,
      moved: (c, t) => `${c}，注意喔！我發現您已經離開家了，家裡的${t}還在煮，請趕快確認有沒有關火！`,
      midway: (c, t, elapsedMins) => `${c}，${t}已經煮了 ${elapsedMins} 分鐘囉，記得留意一下火候！`,
      overheat: (c, t) => `${c}，緊急提醒！感測器偵測到${t}溫度過高或疑似乾燒，請立刻前往廚房查看！`,
      gas: (c) => `${c}，緊急警報！廚房偵測到瓦斯或煙霧異常，請立刻關閉瓦斯、打開窗戶通風，並確保人員安全！`,
      noMotion: (c, t) => `${c}，廚房有一段時間沒有人了，${t}還在進行中，請確認有沒有關火喔！`,
      dismiss: (c) => `好的${c}，已經幫您解除小灶神守護了，辛苦您囉！`,
      preview: (c) => `${c}您好，這是小灶神的提醒聲音測試，時間到了我會這樣提醒您！`,
    },
    settings: {
      heading: '小灶神獨立設定',
      isolatedHint: '此處設定與錄音獨立儲存於本機，不會混入小家人設定或記憶備份檔。',
      languageLabel: '小灶神介面與語音語言（不影響小家人）',
      apiKeySection: 'AI 語音提醒金鑰',
      shareKeyLabel: '未填獨立 Key 時自動沿用小家人的 Gemini API Key',
      shareKeyHint: '關閉後若無獨立 Key，將改用高鐵鐘琴與系統語音提醒。',
      ownApiKeyLabel: '小灶神獨立 Gemini API Key（選填）',
      voiceSection: 'AI 提醒聲線與稱呼',
      callerLabel: '警報時怎麼稱呼使用者',
      callerPlaceholder: '例：爸爸、媽媽、阿嬤',
      previewVoiceBtn: '試聽提醒聲',
      customVoiceTitle: '家人自訂錄音提醒（僅存本機 IndexedDB）',
      customVoiceHint: '可錄製或上傳家人真實聲音（各上限 30 秒 / 10MB），警報時優先播放！',
      slotLabels: { timeout: '時間到提醒', moved: '離家移動警示', midway: '中途提醒', dismiss: '關火回應' },
      recordBtn: '錄音',
      stopRecordBtn: '停止',
      uploadBtn: '上傳音檔',
      playBtn: '試聽',
      deleteBtn: '刪除',
      taskPresetsTitle: '自訂常用煮食項目與分鐘數',
      guardOptionsTitle: '守護與偵測選項',
      midwayEnable: '開啟間隔溫馨提醒（每隔幾分鐘提醒一次）',
      autoDimTitle: '自動省電暗屏延遲時間',
      autoDimOff: '關閉',
      autoDimSec: (s) => `${s} 秒`,
      movementEnable: '開啟 GPS 離家移動警示',
      distanceLabel: '離家判斷距離',
      voiceDismissEnable: '開啟免動手語音喊停（說「關火了」）',
      sensorTitle: '🔌 廚房硬體感測器（預留接口）',
      sensorHint: '未來可接 ESP32、Raspberry Pi 或 Arduino UNO（建議 Wi-Fi WSS 為主，BLE／USB 輔助）。預設停用不耗電。',
      sensorTransportLabel: '傳輸通道模式',
      sensorWssPlaceholder: 'wss://your-pi-tunnel.example/kitchen',
      sensorTokenPlaceholder: '選填：裝置配對驗證 Token',
      sensorCopySample: '複製 JSON 事件格式範例',
      sensorCopied: '已複製範例！',
      sensorSimTitle: '🧪 模擬硬體事件測試（不需硬體即可驗收）',
      simStoveOn: '模擬開火',
      simNoMotion: '模擬無人',
      simOverheat: '模擬高溫',
      simGas: '模擬瓦斯/煙',
      simStoveOff: '模擬關火',
    },
    dismissKeywords: ['關火', '関火', '已經關', '關掉', '好了', '解除', '停止', '關閉', '我知道了'],
    echoKeywords: ['提醒您', '時間到了', '離開家', '緊急警報', '溫度過高', '已經幫您解除'],
  },
  th: {
    title: 'ผู้ช่วยเฝ้าเตา',
    subtitle: 'ตั้งค่าแยก・6 ภาษา・เสียงครอบครัว・GPS',
    homeBtn: 'หน้าหลัก',
    settingsBtn: 'ตั้งค่าเตา',
    backBtn: 'กลับ',
    presets: { soup: 'ต้มซุป / อุ่นอาหาร', stew: 'ตุ๋น / เคี่ยว', boil: 'ต้มน้ำเดือด', fry: 'ทอด / ผัด' },
    step1: '1. เลือกรายการอาหาร',
    step2: '2. ตั้งเวลาเฝ้าเตา',
    minutesUnit: 'นาที',
    startBtn: 'เริ่มเฝ้าเตา',
    runningTitle: 'กำลังเฝ้าเตาอยู่',
    elapsed: (t) => `ผ่านไปแล้ว ${t}`,
    remainingLabel: 'เวลาที่เหลือ',
    confirmOffBtn: 'ปิดแก๊สแล้ว・หยุดเตือน',
    extend5Btn: '+5 นาที',
    dimModeBtn: 'โหมดหรี่จอประหยัดแบต',
    dimWakeHint: 'แตะหน้าจอเพื่อปลุกหน้าจอ',
    midwayHint: (m) => `เตือนทุก ${m} นาที`,
    gpsLabel: 'เตือนเมื่อออกจากบ้าน',
    gpsReady: 'กำลังดูแลด้วย GPS',
    gpsMoved: 'ตรวจพบว่าออกจากบริเวณบ้าน!',
    gpsOff: 'ปิดระบบเตือน GPS อยู่',
    voiceDismissLabel: 'สั่งหยุดด้วยเสียง',
    voiceListening: 'กำลังฟัง (พูดว่า "ปิดแก๊สแล้ว")',
    voicePausedByChat: 'หยุดชั่วคราวขณะคุยกับ AI',
    alarmBannerTimeout: 'หมดเวลาแล้ว! กรุณาตรวจสอบและปิดแก๊สทันที!',
    alarmBannerMoved: 'ตรวจพบว่าคุณออกจากบ้านแล้ว กรุณาตรวจสอบเตาทันที!',
    alarmBannerOverheat: '⚠️ ความร้อนสูงผิดปกติ! กรุณาตรวจดูเตาทันที!',
    alarmBannerGas: '🚨 ตรวจพบแก๊สหรือควันผิดปกติ! กรุณาปิดวาล์วแก๊สและเปิดหน้าต่างทันที!',
    alarmBannerNoMotion: 'ไม่มีคนอยู่ในครัว กรุณาตรวจสอบว่าปิดแก๊สแล้วหรือไม่!',
    safetyDisclaimer: 'คำเตือน: โหมดล็อกหน้าจอหรือประหยัดพลังงานอาจหยุดการแจ้งเตือน ฟีเจอร์นี้เป็นตัวช่วยเท่านั้น ไม่สามารถทดแทนตัวจับเวลาและวาล์วตัดแก๊สจริงได้',
    doneMessage: '✅ ยืนยันปิดแก๊สแล้ว ขอบคุณค่ะ!',
    scripts: {
      timeout: (c, t, m) => `${c}คะ ${t}ต้มมา ${m} นาทีแล้ว หมดเวลาแล้วนะคะ กรุณาไปตรวจดูและปิดแก๊สด้วยค่ะ`,
      moved: (c, t) => `${c}คะ ระวังนะคะ ตรวจพบว่าออกจากบ้านแล้ว แต่${t}ยังต้มอยู่ กรุณารีบตรวจสอบว่าปิดแก๊สหรือยังค่ะ`,
      midway: (c, t, elapsedMins) => `${c}คะ ${t}ต้มมาได้ ${elapsedMins} นาทีแล้วนะคะ อย่าลืมดูไฟด้วยค่ะ`,
      overheat: (c, t) => `${c}คะ แจ้งเตือนฉุกเฉิน ตรวจพบความร้อนสูงสำหรับ${t} กรุณาไปตรวจสอบที่ครัวทันทีค่ะ`,
      gas: (c) => `${c}คะ สัญญาณเตือนฉุกเฉิน ตรวจพบแก๊สหรือควันผิดปกติในครัว กรุณาปิดแก๊สและเปิดหน้าต่างระบายอากาศทันทีค่ะ`,
      noMotion: (c, t) => `${c}คะ ไม่มีคนอยู่ในครัวสักพักแล้ว แต่${t}ยังทำงานอยู่ กรุณาตรวจสอบเตาด้วยนะคะ`,
      dismiss: (c) => `ได้เลยค่ะ${c} ปิดการเฝ้าเตาให้เรียบร้อยแล้วค่ะ`,
      preview: (c) => `สวัสดีค่ะ${c} นี่คือเสียงทดสอบการแจ้งเตือนของผู้ช่วยเฝ้าเตาค่ะ`,
    },
    settings: {
      heading: 'ตั้งค่าผู้ช่วยเฝ้าเตาแยก',
      isolatedHint: 'ตั้งค่าและเสียงบันทึกจะเก็บแยกไว้ในเครื่องนี้เท่านั้น ไม่รวมกับข้อมูลสำรองของ XiaoJiaRen',
      languageLabel: 'ภาษาหน้าจอและเสียงเฝ้าเตา',
      apiKeySection: 'คีย์ API เสียง AI',
      shareKeyLabel: 'ใช้ Gemini API Key ของ XiaoJiaRen เมื่อช่องนี้ว่าง',
      shareKeyHint: 'หากปิดและไม่มีคีย์แยก จะใช้เสียงกระดิ่งและเสียงระบบแทน',
      ownApiKeyLabel: 'Gemini API Key แยก (ไม่บังคับ)',
      voiceSection: 'เสียง AI และคำเรียก',
      callerLabel: 'คำเรียกผู้ใช้ตอนแจ้งเตือน',
      callerPlaceholder: 'เช่น พ่อ, แม่, คุณตา, คุณยาย',
      previewVoiceBtn: 'ฟังตัวอย่าง',
      customVoiceTitle: 'เสียงบันทึกคนในครอบครัว (IndexedDB ในเครื่อง)',
      customVoiceHint: 'บันทึกหรืออัปโหลดเสียงได้ไม่เกิน 30 วินาที / 10MB ต่อช่อง จะเล่นก่อนเสียง AI',
      slotLabels: { timeout: 'หมดเวลา', moved: 'ออกจากบ้าน', midway: 'เตือนระหว่างทาง', dismiss: 'ยืนยันปิดแก๊ส' },
      recordBtn: 'บันทึกเสียง',
      stopRecordBtn: 'หยุด',
      uploadBtn: 'อัปโหลด',
      playBtn: 'ฟัง',
      deleteBtn: 'ลบ',
      taskPresetsTitle: 'รายการอาหารและเวลาที่ตั้งไว้',
      guardOptionsTitle: 'ตัวเลือกการดูแล',
      midwayEnable: 'เปิดการเตือนซ้ำเป็นระยะทุกกี่นาที',
      autoDimTitle: 'หน่วงเวลาหรี่จออัตโนมัติ',
      autoDimOff: 'ปิด',
      autoDimSec: (s) => `${s} วิ`,
      movementEnable: 'เปิดเตือน GPS เมื่อออกจากบ้าน',
      distanceLabel: 'ระยะเตือน',
      voiceDismissEnable: 'เปิดสั่งหยุดด้วยเสียง (พูดว่า "ปิดแก๊สแล้ว")',
      sensorTitle: '🔌 เซนเซอร์ในครัว (ESP32 / Pi / UNO)',
      sensorHint: 'รองรับรูปแบบ kitchen-sensor-v1 (แนะนำ Wi-Fi WSS) ปิดเป็นค่าเริ่มต้น',
      sensorTransportLabel: 'รูปแบบการเชื่อมต่อ',
      sensorWssPlaceholder: 'wss://your-pi-tunnel.example/kitchen',
      sensorTokenPlaceholder: 'ไม่บังคับ: Device token',
      sensorCopySample: 'คัดลอกตัวอย่าง JSON',
      sensorCopied: 'คัดลอกแล้ว!',
      sensorSimTitle: '🧪 ทดสอบเหตุการณ์เซนเซอร์จำลอง',
      simStoveOn: 'เปิดเตา',
      simNoMotion: 'ไม่มีคน',
      simOverheat: 'ร้อนเกิน',
      simGas: 'แก๊ส / ควัน',
      simStoveOff: 'ปิดเตา',
    },
    dismissKeywords: ['ปิดแก๊ส', 'ปิดไฟ', 'ปิดเตา', 'ปิดแล้ว', 'เสร็จแล้ว', 'หยุด', 'พอแล้ว', 'เรียบร้อย'],
    echoKeywords: ['หมดเวลาแล้ว', 'ออกจากบ้าน', 'สัญญาณเตือนฉุกเฉิน', 'ความร้อนสูง'],
  },
  vi: {
    title: 'Canh Bếp An Toàn',
    subtitle: 'Cài đặt riêng・6 ngôn ngữ・Giọng gia đình・GPS',
    homeBtn: 'Trang chủ',
    settingsBtn: 'Cài đặt bếp',
    backBtn: 'Quay lại',
    presets: { soup: 'Nấu canh / Hâm nóng', stew: 'Hầm / Kho', boil: 'Đun nước sôi', fry: 'Chiên / Xào' },
    step1: '1. Chọn món đang nấu',
    step2: '2. Đặt thời gian canh bếp',
    minutesUnit: 'phút',
    startBtn: 'Bắt đầu canh bếp',
    runningTitle: 'Đang canh bếp',
    elapsed: (t) => `Đã nấu ${t}`,
    remainingLabel: 'Còn lại',
    confirmOffBtn: 'Đã tắt bếp・Kết thúc',
    extend5Btn: '+5 phút',
    dimModeBtn: 'Chế độ tối tiết kiệm pin',
    dimWakeHint: 'Chạm vào màn hình để bật sáng lại',
    midwayHint: (m) => `Nhắc mỗi ${m} phút`,
    gpsLabel: 'Cảnh báo rời khỏi nhà',
    gpsReady: 'Đang bảo vệ bằng GPS',
    gpsMoved: 'Phát hiện bạn đã rời khỏi bếp!',
    gpsOff: 'Chưa bật cảnh báo GPS',
    voiceDismissLabel: 'Tắt báo động bằng giọng nói',
    voiceListening: 'Đang nghe (nói "tắt bếp rồi")',
    voicePausedByChat: 'Tạm dừng khi đang trò chuyện AI',
    alarmBannerTimeout: 'Hết giờ rồi! Vui lòng kiểm tra và tắt bếp ngay!',
    alarmBannerMoved: 'Phát hiện bạn đã rời nhà! Vui lòng kiểm tra bếp ngay!',
    alarmBannerOverheat: '⚠️ Cảnh báo quá nhiệt / cạn nồi! Kiểm tra bếp ngay!',
    alarmBannerGas: '🚨 Phát hiện rò rỉ gas / khói bất thường! Khóa gas và mở cửa thông gió ngay!',
    alarmBannerNoMotion: 'Không có người trong bếp, vui lòng kiểm tra lửa!',
    safetyDisclaimer: 'Lưu ý: Chế độ khóa màn hình có thể tạm dừng báo động. Không thay thế van an toàn gas hoặc bộ hẹn giờ vật lý.',
    doneMessage: '✅ Đã xác nhận tắt bếp. Chúc bạn ngon miệng!',
    scripts: {
      timeout: (c, t, m) => `${c} ơi, ${t} đã nấu được ${m} phút rồi, đến giờ kiểm tra và tắt bếp nhé!`,
      moved: (c, t) => `${c} chú ý! Bạn đã rời khỏi nhà trong khi ${t} vẫn đang nấu. Hãy kiểm tra ngay!`,
      midway: (c, t, elapsedMins) => `${c} ơi, ${t} đã nấu được ${elapsedMins} phút rồi, nhớ để ý lửa nhé!`,
      overheat: (c, t) => `${c}, cảnh báo khẩn! Cảm biến phát hiện ${t} quá nóng, hãy kiểm tra bếp ngay!`,
      gas: (c) => `${c}, báo động khẩn cấp! Phát hiện khí gas hoặc khói bất thường trong bếp! Hãy khóa van gas và mở cửa sổ ngay!`,
      noMotion: (c, t) => `${c}, lâu rồi không có ai trong bếp mà ${t} vẫn đang nấu, nhớ kiểm tra nhé!`,
      dismiss: (c) => `Vâng ${c}, đã tắt canh bếp rồi ạ!`,
      preview: (c) => `Xin chào ${c}, đây là âm thanh thử nghiệm của Canh Bếp An Toàn.`,
    },
    settings: {
      heading: 'Cài đặt riêng cho Canh Bếp',
      isolatedHint: 'Cài đặt và bản ghi âm được lưu riêng trên thiết bị này, không lẫn với XiaoJiaRen.',
      languageLabel: 'Ngôn ngữ giao diện & giọng báo bếp',
      apiKeySection: 'Khóa AI giọng nói',
      shareKeyLabel: 'Tự dùng Gemini API Key của XiaoJiaRen khi để trống',
      shareKeyHint: 'Nếu tắt và không nhập key riêng, hệ thống dùng chuông + giọng đọc thiết bị.',
      ownApiKeyLabel: 'Gemini API Key riêng cho Canh Bếp (tuỳ chọn)',
      voiceSection: 'Giọng đọc AI & cách gọi',
      callerLabel: 'Cách gọi người dùng khi báo động',
      callerPlaceholder: 'VD: Mẹ, Bố, Cô',
      previewVoiceBtn: 'Nghe thử',
      customVoiceTitle: 'Ghi âm giọng người thân (chỉ lưu IndexedDB trên máy)',
      customVoiceHint: 'Ghi âm hoặc tải lên tối đa 30 giây / 10MB cho mỗi mục.',
      slotLabels: { timeout: 'Hết giờ', moved: 'Rời khỏi nhà', midway: 'Nhắc giữa chừng', dismiss: 'Đã tắt bếp' },
      recordBtn: 'Ghi âm',
      stopRecordBtn: 'Dừng',
      uploadBtn: 'Tải lên',
      playBtn: 'Nghe',
      deleteBtn: 'Xóa',
      taskPresetsTitle: 'Tùy chỉnh món & thời gian',
      guardOptionsTitle: 'Tùy chọn bảo vệ',
      midwayEnable: 'Nhắc lặp lại mỗi vài phút',
      autoDimTitle: 'Tự động giảm sáng tiết kiệm pin sau',
      autoDimOff: 'Tắt',
      autoDimSec: (s) => `${s} giây`,
      movementEnable: 'Bật cảnh báo GPS khi rời nhà',
      distanceLabel: 'Khoảng cách cảnh báo',
      voiceDismissEnable: 'Bật tắt báo động bằng giọng nói',
      sensorTitle: '🔌 Cảm biến bếp (ESP32 / Pi / UNO)',
      sensorHint: 'Hỗ trợ chuẩn JSON kitchen-sensor-v1 (ưu tiên Wi-Fi WSS). Mặc định tắt.',
      sensorTransportLabel: 'Kênh kết nối',
      sensorWssPlaceholder: 'wss://your-pi-tunnel.example/kitchen',
      sensorTokenPlaceholder: 'Tùy chọn: Token xác thực thiết bị',
      sensorCopySample: 'Sao chép mẫu JSON',
      sensorCopied: 'Đã sao chép!',
      sensorSimTitle: '🧪 Mô phỏng sự kiện cảm biến',
      simStoveOn: 'Bật bếp',
      simNoMotion: 'Vắng người',
      simOverheat: 'Quá nhiệt',
      simGas: 'Gas / Khói',
      simStoveOff: 'Tắt bếp',
    },
    dismissKeywords: ['tắt bếp', 'tat bep', 'xong rồi', 'đã tắt', 'dừng', 'stop', 'ok'],
    echoKeywords: ['đến giờ', 'rời khỏi nhà', 'cảnh báo khẩn', 'báo động khẩn cấp'],
  },
  en: {
    title: 'Cooking Guard',
    subtitle: 'Isolated Settings・6 Languages・Family Voice・GPS Guard',
    homeBtn: 'Home',
    settingsBtn: 'Guard Settings',
    backBtn: 'Back',
    presets: { soup: 'Soup / Reheat', stew: 'Stew / Braise', boil: 'Boil Water', fry: 'Fry / Stir-fry' },
    step1: '1. Select cooking task',
    step2: '2. Set timer duration',
    minutesUnit: 'min',
    startBtn: 'Start Cooking Guard',
    runningTitle: 'Stove Guard Active',
    elapsed: (t) => `Elapsed ${t}`,
    remainingLabel: 'Remaining',
    confirmOffBtn: 'Stove is Off ・ Dismiss',
    extend5Btn: '+5 min',
    dimModeBtn: 'Dim Power-Save Mode',
    dimWakeHint: 'Tap anywhere to wake screen',
    midwayHint: (m) => `Check-in every ${m} min`,
    gpsLabel: 'Away-from-Home Guard',
    gpsReady: 'GPS Guard Active',
    gpsMoved: 'You appear to have left the kitchen area!',
    gpsOff: 'GPS Guard Off',
    voiceDismissLabel: 'Hands-free Voice Dismiss',
    voiceListening: 'Listening (say "stove off")',
    voicePausedByChat: 'Paused during AI voice call',
    alarmBannerTimeout: 'Time is up! Please check and turn off the stove now!',
    alarmBannerMoved: 'You left home while cooking! Please check the stove!',
    alarmBannerOverheat: '⚠️ Overheat / dry-boil detected! Check the stove immediately!',
    alarmBannerGas: '🚨 Gas or smoke alert! Shut off gas and ventilate immediately!',
    alarmBannerNoMotion: 'No one detected in the kitchen — please check the stove!',
    safetyDisclaimer: 'Reminder: Phone lock/power saving may pause alerts. This does not replace a physical timer or gas safety valve.',
    doneMessage: '✅ Stove confirmed off. Enjoy your meal!',
    scripts: {
      timeout: (c, t, m) => `${c}, your ${t} has been cooking for ${m} minutes. Time to check and turn off the stove!`,
      moved: (c, t) => `${c}, attention! You have left home while ${t} is still cooking. Please check the stove immediately!`,
      midway: (c, t, elapsedMins) => `${c}, ${t} has been cooking for ${elapsedMins} minutes. Please keep an eye on the heat!`,
      overheat: (c, t) => `${c}, urgent alert! Overheat detected for ${t}. Please check the kitchen immediately!`,
      gas: (c) => `${c}, emergency! Abnormal gas or smoke detected in the kitchen. Shut off the gas valve and open windows right away!`,
      noMotion: (c, t) => `${c}, nobody has been in the kitchen for a while while ${t} is cooking. Please check the stove!`,
      dismiss: (c) => `Got it ${c}. Cooking Guard is now turned off.`,
      preview: (c) => `Hello ${c}, this is a Cooking Guard voice alert test.`,
    },
    settings: {
      heading: 'Independent Guard Settings',
      isolatedHint: 'Stored separately on this device. Never mixed into XiaoJiaRen settings or memory backups.',
      languageLabel: 'Guard UI & Alert Language',
      apiKeySection: 'AI Voice Alert API Key',
      shareKeyLabel: 'Reuse XiaoJiaRen Gemini API Key when empty',
      shareKeyHint: 'If off and empty, alerts use chime + device speech synthesis.',
      ownApiKeyLabel: 'Separate Gemini API Key (optional)',
      voiceSection: 'AI Voice & Caller Name',
      callerLabel: 'How alerts should address you',
      callerPlaceholder: 'e.g. Mom, Dad, Jerry',
      previewVoiceBtn: 'Preview Voice',
      customVoiceTitle: 'Family Voice Recordings (local IndexedDB only)',
      customVoiceHint: 'Record or upload up to 30s / 10MB per slot. Takes priority over AI voice.',
      slotLabels: { timeout: 'Time Up', moved: 'Left Home', midway: 'Midway', dismiss: 'Confirmed Off' },
      recordBtn: 'Record',
      stopRecordBtn: 'Stop',
      uploadBtn: 'Upload',
      playBtn: 'Play',
      deleteBtn: 'Delete',
      taskPresetsTitle: 'Custom Task Presets',
      guardOptionsTitle: 'Guard Options',
      midwayEnable: 'Repeat gentle check-in every N minutes',
      autoDimTitle: 'Auto power-save dim delay',
      autoDimOff: 'Off',
      autoDimSec: (s) => `${s}s`,
      movementEnable: 'Enable GPS away-from-home alert',
      distanceLabel: 'Alert distance',
      voiceDismissEnable: 'Enable hands-free voice dismiss',
      sensorTitle: '🔌 Kitchen Hardware Sensors (Reserved)',
      sensorHint: 'Ready for ESP32, Raspberry Pi, or Arduino UNO (Wi-Fi WSS recommended). Off by default.',
      sensorTransportLabel: 'Transport Mode',
      sensorWssPlaceholder: 'wss://your-pi-tunnel.example/kitchen',
      sensorTokenPlaceholder: 'Optional: device pair token',
      sensorCopySample: 'Copy JSON Event Sample',
      sensorCopied: 'Copied!',
      sensorSimTitle: '🧪 Simulate Sensor Events',
      simStoveOn: 'Stove On',
      simNoMotion: 'No Motion',
      simOverheat: 'Overheat',
      simGas: 'Gas / Smoke',
      simStoveOff: 'Stove Off',
    },
    dismissKeywords: ['stove off', 'turned off', 'all done', 'i turned it off', 'stop alarm', 'dismiss'],
    echoKeywords: ['time to check', 'left home', 'urgent alert', 'emergency!'],
  },
  id: {
    title: 'Penjaga Kompor',
    subtitle: 'Pengaturan Terpisah・6 Bahasa・Rekaman Keluarga・GPS',
    homeBtn: 'Beranda',
    settingsBtn: 'Pengaturan',
    backBtn: 'Kembali',
    presets: { soup: 'Sup / Hangatkan', stew: 'Rebus / Semur', boil: 'Masak Air', fry: 'Goreng / Tumis' },
    step1: '1. Pilih menu masakan',
    step2: '2. Atur waktu memasak',
    minutesUnit: 'menit',
    startBtn: 'Mulai Jaga Kompor',
    runningTitle: 'Sedang Menjaga Kompor',
    elapsed: (t) => `Berjalan ${t}`,
    remainingLabel: 'Sisa waktu',
    confirmOffBtn: 'Kompor Mati ・ Selesai',
    extend5Btn: '+5 menit',
    dimModeBtn: 'Mode Gelap Hemat Daya',
    dimWakeHint: 'Ketuk layar untuk menyalakan kembali',
    midwayHint: (m) => `Pengingat tiap ${m} menit`,
    gpsLabel: 'Peringatan Keluar Rumah',
    gpsReady: 'Perlindungan GPS Aktif',
    gpsMoved: 'Terdeteksi Anda telah meninggalkan dapur!',
    gpsOff: 'Peringatan GPS Nonaktif',
    voiceDismissLabel: 'Matikan alarm dengan suara',
    voiceListening: 'Mendengarkan (katakan "kompor mati")',
    voicePausedByChat: 'Dijeda saat panggilan AI',
    alarmBannerTimeout: 'Waktu habis! Segera periksa dan matikan kompor!',
    alarmBannerMoved: 'Anda meninggalkan rumah saat memasak! Cek kompor segera!',
    alarmBannerOverheat: '⚠️ Terdeteksi panas berlebih! Periksa kompor segera!',
    alarmBannerGas: '🚨 Bahaya gas atau asap! Tutup gas dan buka jendela segera!',
    alarmBannerNoMotion: 'Tidak ada orang di dapur, mohon periksa kompor!',
    safetyDisclaimer: 'Catatan: Layar terkunci bisa menjeda alarm. Fitur ini tidak menggantikan pengatur waktu atau katup pengaman gas fisik.',
    doneMessage: '✅ Kompor dipastikan mati. Selamat menikmati hidangan!',
    scripts: {
      timeout: (c, t, m) => `${c}, ${t} sudah dimasak selama ${m} menit. Waktunya cek dan matikan kompor!`,
      moved: (c, t) => `${c}, perhatian! Anda sudah meninggalkan rumah sementara ${t} masih dimasak. Segera cek kompor!`,
      midway: (c, t, elapsedMins) => `${c}, ${t} sudah dimasak ${elapsedMins} menit. Tolong perhatikan apinya ya!`,
      overheat: (c, t) => `${c}, peringatan darurat! Sensor mendeteksi panas berlebih pada ${t}. Segera cek dapur!`,
      gas: (c) => `${c}, bahaya darurat! Gas atau asap tidak normal terdeteksi di dapur. Tutup katup gas dan buka ventilasi sekarang!`,
      noMotion: (c, t) => `${c}, sudah lama tidak ada orang di dapur saat ${t} dimasak. Mohon cek kompor!`,
      dismiss: (c) => `Baik ${c}, penjaga kompor sudah dimatikan.`,
      preview: (c) => `Halo ${c}, ini adalah tes suara peringatan Penjaga Kompor.`,
    },
    settings: {
      heading: 'Pengaturan Terpisah Penjaga Kompor',
      isolatedHint: 'Tersimpan terpisah di perangkat ini, tidak tercampur dengan pengaturan XiaoJiaRen.',
      languageLabel: 'Bahasa Tampilan & Suara Alarm',
      apiKeySection: 'Kunci API Suara AI',
      shareKeyLabel: 'Gunakan API Key XiaoJiaRen bila kosong',
      shareKeyHint: 'Jika dimatikan & kosong, alarm memakai bel + suara perangkat.',
      ownApiKeyLabel: 'Gemini API Key Terpisah (opsional)',
      voiceSection: 'Suara AI & Panggilan',
      callerLabel: 'Panggilan pengguna saat alarm',
      callerPlaceholder: 'cth: Ibu, Ayah, Kak',
      previewVoiceBtn: 'Tes Suara',
      customVoiceTitle: 'Rekaman Suara Keluarga (IndexedDB lokal)',
      customVoiceHint: 'Rekam atau unggah maks 30 dtk / 10MB per slot.',
      slotLabels: { timeout: 'Waktu Habis', moved: 'Keluar Rumah', midway: 'Tengah Waktu', dismiss: 'Kompor Mati' },
      recordBtn: 'Rekam',
      stopRecordBtn: 'Berhenti',
      uploadBtn: 'Unggah',
      playBtn: 'Putar',
      deleteBtn: 'Hapus',
      taskPresetsTitle: 'Menu & Durasi Kustom',
      guardOptionsTitle: 'Opsi Penjagaan',
      midwayEnable: 'Pengingat berulang tiap beberapa menit',
      autoDimTitle: 'Tunda redup otomatis hemat daya',
      autoDimOff: 'Mati',
      autoDimSec: (s) => `${s} dtk`,
      movementEnable: 'Aktifkan peringatan GPS keluar rumah',
      distanceLabel: 'Jarak peringatan',
      voiceDismissEnable: 'Aktifkan matikan alarm lewat suara',
      sensorTitle: '🔌 Sensor Dapur (ESP32 / Pi / UNO)',
      sensorHint: 'Format JSON kitchen-sensor-v1 (utamakan Wi-Fi WSS). Default nonaktif.',
      sensorTransportLabel: 'Mode Koneksi',
      sensorWssPlaceholder: 'wss://your-pi-tunnel.example/kitchen',
      sensorTokenPlaceholder: 'Opsional: Token perangkat',
      sensorCopySample: 'Salin Contoh JSON',
      sensorCopied: 'Tersalin!',
      sensorSimTitle: '🧪 Simulasi Event Sensor',
      simStoveOn: 'Kompor Nyala',
      simNoMotion: 'Tanpa Orang',
      simOverheat: 'Panas Tinggi',
      simGas: 'Gas / Asap',
      simStoveOff: 'Kompor Mati',
    },
    dismissKeywords: ['kompor mati', 'sudah mati', 'matikan', 'selesai', 'berhenti', 'stop'],
    echoKeywords: ['waktunya cek', 'meninggalkan rumah', 'peringatan darurat', 'bahaya darurat'],
  },
  'fil-PH': {
    title: 'Bantay Kalan',
    subtitle: 'Hiwalay na Setting・6 Wika・Boses Pamilya・GPS Guard',
    homeBtn: 'Home',
    settingsBtn: 'Setting ng Kalan',
    backBtn: 'Bumalik',
    presets: { soup: 'Sabaw / Init', stew: 'Nilaga / Adobo', boil: 'Pakulo ng Tubig', fry: 'Prito / Gisa' },
    step1: '1. Piliin ang niluluto',
    step2: '2. Itakda ang oras',
    minutesUnit: 'minuto',
    startBtn: 'Simulan ang Bantay Kalan',
    runningTitle: 'Nagbabantay ng Kalan',
    elapsed: (t) => `Lumipas: ${t}`,
    remainingLabel: 'Natitirang oras',
    confirmOffBtn: 'Patay na ang Kalan・Isara',
    extend5Btn: '+5 min',
    dimModeBtn: 'Madilim na Tipid-Baterya',
    dimWakeHint: 'Pindutin ang screen para lumiwanag ulit',
    midwayHint: (m) => `Paalala tuwing ${m} min`,
    gpsLabel: 'Babala sa Pag-alis ng Bahay',
    gpsReady: 'Aktibo ang GPS Guard',
    gpsMoved: 'Mukhang umalis ka na sa bahay!',
    gpsOff: 'Naka-off ang GPS Guard',
    voiceDismissLabel: 'Patayin gamit ang boses',
    voiceListening: 'Nakikinig (sabihin "patay na ang kalan")',
    voicePausedByChat: 'Naka-pause habang kausap ang AI',
    alarmBannerTimeout: 'Tapos na ang oras! Pakisuri at patayin ang kalan ngayon!',
    alarmBannerMoved: 'Umalis ka ng bahay habang nagluluto! Pakitingnan ang kalan!',
    alarmBannerOverheat: '⚠️ Sobrang init! Suriin agad ang kalan!',
    alarmBannerGas: '🚨 Babala sa gas o usok! Isara agad ang gas at magpahangin!',
    alarmBannerNoMotion: 'Walang tao sa kusina — pakisuri ang kalan!',
    safetyDisclaimer: 'Paalala: Maaaring huminto ang alarm kapag naka-lock ang phone. Hindi ito kapalit ng pisikal na timer o gas valve.',
    doneMessage: '✅ Kumpirmadong patay na ang kalan. Salamat!',
    scripts: {
      timeout: (c, t, m) => `${c}, ${m} minuto nang niluluto ang ${t}. Oras na para tingnan at patayin ang kalan!`,
      moved: (c, t) => `${c}, ingat! Umalis ka ng bahay habang niluluto ang ${t}. Tingnan agad ang kalan!`,
      midway: (c, t, elapsedMins) => `${c}, ${elapsedMins} minuto nang niluluto ang ${t}. Bantayan po ang apoy!`,
      overheat: (c, t) => `${c}, emergency! Sobrang init ang na-detect para sa ${t}. Tingnan agad ang kusina!`,
      gas: (c) => `${c}, emergency alarm! May kakaibang gas o usok sa kusina. Isara ang gas at buksan ang bintana agad!`,
      noMotion: (c, t) => `${c}, matagal nang walang tao sa kusina habang niluluto ang ${t}. Pakisuri ang kalan!`,
      dismiss: (c) => `Sige ${c}, naka-off na ang Bantay Kalan.`,
      preview: (c) => `Kumusta ${c}, ito ay pagsubok ng boses para sa Bantay Kalan.`,
    },
    settings: {
      heading: 'Hiwalay na Setting ng Bantay Kalan',
      isolatedHint: 'Naka-save nang hiwalay sa device na ito at hindi kasama sa XiaoJiaRen backup.',
      languageLabel: 'Wika ng Display at Boses ng Kalan',
      apiKeySection: 'AI Voice API Key',
      shareKeyLabel: 'Gamitin ang XiaoJiaRen Gemini API Key kapag walang laman',
      shareKeyHint: 'Kapag naka-off at walang laman, gagamit ng chime at boses ng device.',
      ownApiKeyLabel: 'Hiwalay na Gemini API Key (opsyonal)',
      voiceSection: 'Boses ng AI at Tawag',
      callerLabel: 'Tawag sa gumagamit kapag nag-alarm',
      callerPlaceholder: 'hal: Nanay, Tatay, Ate',
      previewVoiceBtn: 'Subukan',
      customVoiceTitle: 'Recording ng Pamilya (lokal na IndexedDB lang)',
      customVoiceHint: 'Mag-record o mag-upload hanggang 30s / 10MB bawat slot.',
      slotLabels: { timeout: 'Tapos ang Oras', moved: 'Umalis ng Bahay', midway: 'Gitna ng Oras', dismiss: 'Patay na Kalan' },
      recordBtn: 'I-record',
      stopRecordBtn: 'Itigil',
      uploadBtn: 'I-upload',
      playBtn: 'Pakinggan',
      deleteBtn: 'Burahin',
      taskPresetsTitle: 'Mga Custom na Luto at Oras',
      guardOptionsTitle: 'Mga Opsyon ng Bantay',
      midwayEnable: 'Paulit-ulit na paalala tuwing ilang minuto',
      autoDimTitle: 'Auto dim tipid-baterya pagkalipas ng',
      autoDimOff: 'Off',
      autoDimSec: (s) => `${s}s`,
      movementEnable: 'I-on ang GPS babala sa pag-alis',
      distanceLabel: 'Layo ng babala',
      voiceDismissEnable: 'I-on ang pagpatay gamit ang boses',
      sensorTitle: '🔌 Kitchen Sensor (ESP32 / Pi / UNO)',
      sensorHint: 'Format na kitchen-sensor-v1 (Wi-Fi WSS ang rekomendado). Naka-off bilang default.',
      sensorTransportLabel: 'Paraan ng Koneksyon',
      sensorWssPlaceholder: 'wss://your-pi-tunnel.example/kitchen',
      sensorTokenPlaceholder: 'Opsyonal: Device token',
      sensorCopySample: 'Kopyahin ang JSON Sample',
      sensorCopied: 'Nakopya!',
      sensorSimTitle: '🧪 Subukan ang Sensor Event',
      simStoveOn: 'Buksan Kalan',
      simNoMotion: 'Walang Tao',
      simOverheat: 'Sobrang Init',
      simGas: 'Gas / Usok',
      simStoveOff: 'Patayin Kalan',
    },
    dismissKeywords: ['patay na', 'patayin', 'tapos na', 'stop', 'okay na', 'isara'],
    echoKeywords: ['oras na para', 'umalis ka ng bahay', 'emergency alarm'],
  },
};

export const isVoiceDismissCommandForLang = (transcript: string, lang: CookingLanguage): boolean => {
  const normalized = transcript.trim().toLowerCase();
  if (!normalized) return false;
  return COOKING_TRANSLATIONS[lang].dismissKeywords.some((kw) => normalized.includes(kw.toLowerCase()));
};

export const isAiAlarmEchoForLang = (transcript: string, lang: CookingLanguage): boolean => {
  const normalized = transcript.trim().toLowerCase();
  if (!normalized) return false;
  return COOKING_TRANSLATIONS[lang].echoKeywords.some((kw) => normalized.includes(kw.toLowerCase()));
};
