export const UI_STRINGS = {
  en: {
    appTitle: 'CleanBreath Companion',
    appSubtitle: 'Practical winter smog & clean-air planner for Indian families',
    languageLabel: 'Language',
    darkModeBtn: 'Dark theme',
    lightModeBtn: 'Light theme',
    disclaimerTitle: 'Important:',
    disclaimerText:
      'Informational guidance only — not medical advice. Consult a qualified doctor for breathing symptoms, asthma flare-ups, or emergencies.',
    step1Title: '1. Check Your Local Air Quality',
    cityLabel: 'City or neighbourhood',
    cityHelp: 'Type at least 2 letters and pick your area, or tap a quick city below.',
    quickCities: 'Quick select:',
    step2Title: '2. Tell Us About Your Household',
    householdLegend: 'Household members & health sensitivities (select all that apply)',
    commuteLabel: 'Main daily commute',
    cookingLabel: 'Primary cooking fuel',
    homeLabel: 'Home type',
    budgetLabel: 'Monthly/upgrade budget',
    notesLabel: 'Optional routine note (e.g., morning school run, ground-floor dust)',
    resultsTitle: '3. Your Family Clean Air Plan',
    simulatorTitle: '4. “What-If” Daily Exposure Simulator',
    chatTitle: '5. Ask a Follow-Up Question',
  },
  hi: {
    appTitle: 'क्लीनब्रेथ साथी (CleanBreath)',
    appSubtitle: 'भारत में सर्दियों के स्मॉग और वायु प्रदूषण से बचाव की पारिवारिक योजना',
    languageLabel: 'भाषा',
    darkModeBtn: 'डार्क थीम',
    lightModeBtn: 'लाइट थीम',
    disclaimerTitle: 'महत्वपूर्ण सूचना:',
    disclaimerText:
      'यह केवल सामान्य जानकारी है — चिकित्सकीय सलाह नहीं। सांस की तकलीफ या दमा बढ़ने पर डॉक्टर से संपर्क करें।',
    step1Title: '1. अपने क्षेत्र की वायु गुणवत्ता (AQI) जांचें',
    cityLabel: 'शहर या इलाका',
    cityHelp: 'कम से कम 2 अक्षर लिखें या नीचे से शहर चुनें।',
    quickCities: 'त्वरित चयन:',
    step2Title: '2. अपने परिवार की जानकारी दें',
    householdLegend: 'परिवार के सदस्य और स्वास्थ्य संवेदनशीलता (सभी लागू विकल्प चुनें)',
    commuteLabel: 'दैनिक आवागमन का तरीका',
    cookingLabel: 'खाना पकाने का मुख्य ईंधन',
    homeLabel: 'घर का प्रकार',
    budgetLabel: 'बजट स्तर',
    notesLabel: 'वैकल्पिक नोट (जैसे सुबह स्कूल जाना, घर के पास निर्माण कार्य)',
    resultsTitle: '3. आपकी पारिवारिक स्वच्छ वायु योजना',
    simulatorTitle: '4. “अगर ऐसा करें तो?” दैनिक जोखिम सिम्युलेटर',
    chatTitle: '5. अनुवर्ती प्रश्न पूछें',
  },
  mr: {
    appTitle: 'क्लीनब्रेथ साथी (CleanBreath)',
    appSubtitle: 'भारतातील हिवाळी धुके व हवा प्रदूषणापासून बचावासाठी कौटुंबिक आराखडा',
    languageLabel: 'भाषा',
    darkModeBtn: 'डार्क थीम',
    lightModeBtn: 'लाइट थीम',
    disclaimerTitle: 'महत्त्वाची सूचना:',
    disclaimerText:
      'ही केवळ माहितीपूर्ण मार्गदर्शक तत्त्वे आहेत — वैद्यकीय सल्ला नाही. श्वसनाच्या त्रासासाठी डॉक्टरांचा सल्ला घ्या.',
    step1Title: '1. तुमच्या भागातील हवेची गुणवत्ता (AQI) तपासा',
    cityLabel: 'शहर किंवा परिसर',
    cityHelp: 'किमान २ अक्षरे टाइप करा किंवा खालील शहर निवडा.',
    quickCities: 'झटपट निवड:',
    step2Title: '2. तुमच्या कुटुंबाची माहिती द्या',
    householdLegend: 'कुटुंबातील सदस्य व आरोग्य संवेदनशीलता (लागू असलेले निवडा)',
    commuteLabel: 'दररोजचा प्रवास',
    cookingLabel: 'स्वयंपाकाचे मुख्य इंधन',
    homeLabel: 'घराचा प्रकार',
    budgetLabel: 'बजेट स्तर',
    notesLabel: 'ऐच्छिक टीप (उदा. सकाळची शाळा, जवळचे बांधकाम)',
    resultsTitle: '3. तुमचा कौटुंबिक स्वच्छ हवा आराखडा',
    simulatorTitle: '4. “जर असे केले तर?” दैनंदिन प्रदूषण सिम्युलेटर',
    chatTitle: '5. पुढील प्रश्न विचारा',
  },
};

/**
 * Applies translated UI strings across `[data-i18n]` elements for the selected language.
 * @param {string} lang - Language code ('en' | 'hi' | 'mr')
 * @returns {void}
 */
export function applyUiLanguage(lang) {
  const dict = UI_STRINGS[lang] || UI_STRINGS.en;
  document.documentElement.lang = lang === 'hi' || lang === 'mr' ? lang : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key && dict[key]) {
      el.textContent = dict[key];
    }
  });
}
