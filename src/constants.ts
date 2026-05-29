import { RingtoneTemplate } from './types';

// --- App Metadata ---
export const APP_NAME = "الآن";
export const APP_TAGLINE = "تواصل للحظة الحالية فقط";

// --- Configuration ---
export const HEARTBEAT_INTERVAL_MS = 4000;
export const CONNECTION_TIMEOUT_MS = 30000;
export const ICE_GATHERING_TIMEOUT_MS = 5000;

// --- Firebase Paths ---
export const DB_PATHS = {
  SESSIONS: 'sessions',
  STATUS: 'status',
  OFFER: 'offer',
  ANSWER: 'answer',
  HOST_CANDIDATES: 'hostCandidates',
  GUEST_CANDIDATES: 'guestCandidates',
  MESSAGES: 'messages', // For signaling/fallback only
  PAGERS: 'pagers',
  FEEDBACK: 'feedback', // New: For user messages to admin
  ADMIN_CONFIG: 'admin_config',
};

// --- Admin Config ---
export const ADMIN_EMAIL = "mushiralmahsani0@gmail.com";
export const IS_DEV_MODE = true; 
// Password is 'alaan-admin-2026' encoded in Base64 for basic obfuscation
export const ADMIN_PWD_HASH = "YWxhYW4tYWRtaW4tMjAyNg=="; 

// --- Discovery Security ---
export const UDP_DISCOVERY_SECRET = "alaan-discovery-v2-secure";

// --- WebRTC Config ---
export const ICE_SERVERS = {
  iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun4.l.google.com:19302' },
      { urls: 'stun:stun.services.mozilla.com' },
      { urls: 'stun:global.stun.twilio.com:3478' },
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.nextcloud.com:443' },
      { urls: 'stun:stun.voip.blackberry.com:3478' },
      { urls: 'stun:stun.sipgate.net:3478' },
      { urls: 'stun:stun.ekiga.net' },
      { urls: 'stun:stun.ideasip.com' },
      { urls: 'stun:stun.schlund.de' },
      { urls: 'stun:stun.stunprotocol.org' },
      { urls: 'stun:stun.voiparound.com' },
      { urls: 'stun:stun.voipbuster.com' },
      { urls: 'stun:stun.voipstunt.com' },
      { urls: 'stun:stun.voxgratia.org' },
      { urls: 'stun:stun.xten.com' },
      // Free TURN servers for fallback (Metered)
      {
        urls: 'turn:global.relay.metered.ca:80',
        username: '83eebabf8b4cce9d5dbcb149',
        credential: '82fb3a398c9d2c0e56f2f22c608226012674251d14e9f74a'
      },
      {
        urls: 'turn:global.relay.metered.ca:443',
        username: '83eebabf8b4cce9d5dbcb149',
        credential: '82fb3a398c9d2c0e56f2f22c608226012674251d14e9f74a'
      },
      {
        urls: 'turn:global.relay.metered.ca:443?transport=tcp',
        username: '83eebabf8b4cce9d5dbcb149',
        credential: '82fb3a398c9d2c0e56f2f22c608226012674251d14e9f74a'
      }
  ]
};

// --- Emojis ---
export const EMOJI_CATEGORIES = {
    RECENT: ["❤️", "😂", "👍", "😮", "🔥", "🎉", "😡", "😢", "👋", "👀", "✅", "🌹", "✨", "🤣", "🤔"],
    FACES: ["😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "🙃", "😉", "😊", "😇", "🥰", "😍", "🤩", "😘", "😗", "😚", "😙", "😋", "😛", "😜", "🤪", "😝", "🤑", "🤗", "🤭", "🤫", "🤔", "🤐", "🤨", "😐", "😑", "😶", "😏", "🙄", "😬", "🤥", "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕", "🤢", "🤮", "🤧", "🥵", "🥶", "🥴", "😵", "🤯", "🤠", "🥳", "😎", "🤓", "🧐", "😕", "😟", "🙁", "☹️", "😮", "😯", "😲", "😳", "🥺", "😦", "😧", "😨", "😰", "😥", "😢", "😭", "😱", "😖", "😣", "😞", "😓", "😩", "😫", "🥱", "😤", "😡", "😠", "🤬", "😈", "👿", "💀", "☠️", "💩", "🤡", "👹", "👺", "👻", "👽", "👾", "🤖"],
    HANDS: ["👋", "🤚", "🖐", "✋", "🖖", "👌", "🤏", "✌️", "🤞", "🤟", "🤘", "🤙", "👈", "👉", "👆", "🖕", "👇", "☝️", "👍", "👎", "✊", "👊", "🤛", "🤜", "👏", "🙌", "👐", "🤲", "🤝", "🙏", "✍️", "💅", "🤳", "💪"],
    HEARTS: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❣️", "💕", "💞", "💓", "💗", "💖", "💘", "💝", "💟", "☮️", "✝️", "☪️", "🕉", "☸️", "✡️", "🔯", "🕎", "☯️", "☦️", "🛐", "⛎", "♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓", "🆔"],
    NATURE: ["💐", "🌹", "🥀", "🌺", "🌸", "🌼", "🌻", "🌞", "🌝", "🌛", "🌜", "🌚", "🌕", "🌖", "🌗", "🌘", "🌑", "🌓", "🌔", "🌙", "🌎", "🌍", "🌏", "🪐", "💫", "⭐️", "🌟", "✨", "⚡️", "☄️", "💥", "🔥", "🌪", "🌈", "☀️", "🌤", "⛅️", "🌥", "☁️", "🌦", "🌧", "⛈", "🌩", "🌨", "❄️", "☃️", "⛄️", "🌬", "💨", "💧", "💦", "☔️", "☂️", "🌊", "🌫"],
};
export const RINGTONE_TEMPLATES: RingtoneTemplate[] = [
  {
    id: 'alaan',
    label: 'الآن (الافتراضي)',
    desc: 'نغمة هادئة ومميزة للتطبيق',
    iconName: 'MessageCircle',
    color: 'emerald',
    soundConfig: { waveType: 'sine', baseFreq: 800, targetFreq: 1200, duration: 0.2, interval: 1000, ramp: 'exponential' }
  },
  {
    id: 'emergency',
    label: 'طوارئ',
    desc: 'صوت قوي يشبه السارينة للحالات القصوى',
    iconName: 'Siren',
    color: 'rose',
    soundConfig: { waveType: 'sawtooth', baseFreq: 700, targetFreq: 1500, duration: 0.6, interval: 600, ramp: 'linear' }
  },
  {
    id: 'urgent',
    label: 'عاجل',
    desc: 'رنين سريع ومتقطع',
    iconName: 'Zap',
    color: 'amber',
    soundConfig: { waveType: 'square', baseFreq: 880, targetFreq: 880, duration: 0.15, interval: 300, ramp: 'none' }
  },
  {
    id: 'important',
    label: 'هام',
    desc: 'نبضات عميقة للتنبيهات الجادة',
    iconName: 'AlertCircle',
    color: 'blue',
    soundConfig: { waveType: 'triangle', baseFreq: 400, targetFreq: 600, duration: 0.4, interval: 800, ramp: 'linear' }
  },
  {
    id: 'alert',
    label: 'تنبيه',
    desc: 'رنين كلاسيكي للفت الانتباه',
    iconName: 'Bell',
    color: 'purple',
    soundConfig: { waveType: 'sine', baseFreq: 600, targetFreq: 900, duration: 0.1, interval: 200, ramp: 'linear' } 
  },
  {
    id: 'custom',
    label: 'نغمة مخصصة',
    desc: 'اختر ملف صوتي من جهازك (MP3/WAV)',
    iconName: 'Music',
    color: 'slate',
    soundConfig: { waveType: 'custom', baseFreq: 0, targetFreq: 0, duration: 0, interval: 0, ramp: 'none' } 
  }
];

// --- UI Texts ---
export const TEXTS = {
  HOME: {
    HOST_BTN: "بدء الدردشة",
    JOIN_BTN: "الانضمام إلى الدردشة",
    DESC: "لا سجلات. لا هوية. مشفر تماماً.",
    SETTINGS: "إعدادات المناداة",
    PAGER_ACTIVE: "جهازك جاهز لاستقبال التنبيهات باسم:",
    PAGER_NOT_SET: "لم يتم تعيين كود مناداة",
  },
    HOST: {
    TITLE: "تهيئة الدردشة",
    CODE_LABEL: "رمز الجلسة المؤقت",
    WAITING: "بانتظار الطرف الآخر...",
    INCOMING_TITLE: "طلب جلسة وارد",
    INCOMING_DESC: "هل أنت مستعد للانضمام للجلسة الآن؟ اضغط قبول أو رفض",
    ACCEPT: "قبول",
    REJECT: "رفض",
    STOP: "إلغاء",
    WARNING: "هذا الرمز صالح لمرة واحدة فقط",
    ERR_PASS_SHORT: "كلمة المرور ضعيفة. استخدم 6 أحرف على الأقل.",
    TIMEOUT_MSG: "انتهت مهلة الجلسة لعدم وجود نشاط.",
    RING_RECEIVED: "🔔 وصلك تنبيه رنين من أحد المتصلين!",
    PAGER_SECTION_TITLE: "هل تريد مناداة الطرف الآخر؟",
    PAGER_INPUT_PLACEHOLDER: "أدخل كود المناداة الخاص بصديقك",
    PAGER_BTN: "نداء",
    PAGER_STOP_BTN: "إيقاف النداء",
    PAGER_SENDING: "جاري طلب الجلسة...",
    PAGER_RETRYING: "أحاول مجدداً...",
    PAGER_RINGING: "يرن الآن...",
    PAGER_DELIVERED: "تم استلام الإشارة ويجري إعداد الانضمام للجلسة",
    PAGER_BUSY: "المنادى مشغول ولا يريد الانضمام",
  },
  JOIN: {
    TITLE: "الانضمام إلى الدردشة",
    INPUT_PLACEHOLDER: "أدخل كلمة المرور المتفق عليها",
    CONNECT_BTN: "إرسال الطلب",
    CANCEL: "إلغاء",
    WAITING_APPROVAL: "بانتظار الطرف الآخر...",
  },
  SESSION: {
    ENCRYPTED_MSG: "هذه المحادثة مشفرة تماماً.",
    END_BTN: "إنهاء الجلسة",
    TYPE_PLACEHOLDER: "اكتب رسالة...",
    PEER_LEFT: "غادر الطرف الآخر المحادثة.",
    YOU_LEFT: "لقد غادرت المحادثة.",
    VIDEO_OFF_TIP: "تم إيقاف الكاميرا.",
    NEW_REQUEST_TITLE: "طلب انضمام جديد",
    NEW_REQUEST_DESC: "هناك طرف يرغب بالانضمام للمحادثة الحالية.",
    SECURITY_MODAL_TITLE: "تشفير تام (E2EE)",
    SECURITY_MODAL_DESC: "هذه الجلسة مشفرة من الطرف إلى الطرف. الرمز أدناه هو بصمة رقمية فريدة لهذه المكالمة فقط لضمان الخصوصية.",
    SECURITY_KEYS_LABEL: "بصمة التشفير",
    FILE_TOO_LARGE: "عذراً، حجم الملف كبير جداً. الحد الأقصى 10 ميجابايت.",
    UPLOADING: "جاري التشفير والإرسال...",
    DOWNLOAD: "تحميل",
    RECONNECTING: "الشبكة لدى الطرف الآخر غير مستقرة ، يرجى الانتظار",
    SESSION_ENDED: "انتهت المحادثة، إلى لقاء قريب! 👋",
    CONN_LOST: "انقطع الاتصال مع الطرف الآخر (انتهاء المهلة).",
    HOST_CANCELLED: "تم إلغاء الجلسة من قبل المضيف",
    JOIN_REJECTED: "تم رفض الطلب من المضيف",
    P2P_TIMEOUT: "تعذر تأمين الاتصال المباشر (انتهاء المهلة).",
    HOST_TIMEOUT: "لم يتم الرد من المضيف (انتهاء المهلة).",
  },
  ALARM: {
    TITLE: "طلب جلسة",
    DESC: "صديقك يطلب منك الانضمام لجلسة محادثة الآن",
    ACCEPT: "قبول والذهاب",
    REJECT: "مشغول / رفض",
  },
  SETTINGS: {
    TITLE: "الإعدادات",
    DESC: "تخصيص تجربتك في تطبيق الآن للدردشة الفورية والآمنة.",
    INPUT_LABEL: "كود المناداة الخاص بي",
    BACKGROUND_LABEL: "السماح بالعمل في الخلفية وتلقي التنبيهات",
    RINGTONE_LABEL: "نمط الرنين والتنبيه",
    SAVE: "حفظ الإعدادات",
    SAVED: "تم الحفظ",
    CUSTOM_FILE_BTN: "اختيار نغمة (MP3/WAV)",
    CUSTOM_FILE_HINT: "الحد الأقصى 2 ميجابايت",
    ERR_FILE_LARGE: "حجم الملف كبير جداً. يرجى اختيار ملف أصغر من 2 ميجابايت."
  },
  ERRORS: {
    NO_NET: "لا يوجد اتصال بالانترنت. تحقق من الشبكة.",
    CONN_FAILED: "تعذر الوصول للمضيف. تأكد من الرمز أو حاول لاحقاً.",
    JOIN_FAILED: "فشل الانضمام للجلسة. حاول مرة أخرى.",
    ID_TAKEN: "هذا الرمز مستخدم بالفعل. يرجى اختيار رمز آخر أو الانضمام للجلسة الحالية.",
    PAGER_TIMEOUT: "لم يتم الرد. حاول مرة أخرى.",
    PAGER_NOT_FOUND: "الجهاز غير متاح حالياً، حاول مجدداً.",
  }
};