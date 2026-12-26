/**
 * FairTyper - Hindi Devanagari Practice Content Library
 * 100% Client-side. Pure frontend.
 *
 * Categorized by difficulty (beginner, intermediate, advanced),
 * specific pedagogical typing drills (matras, conjuncts, nasals, punctuation),
 * natural sentences, paragraphs, and literary quotes.
 */

// ---------------------------------------------------------------------------
// 1. Vocabulary Word Pools
// ---------------------------------------------------------------------------

export const HINDI_BEGINNER_WORDS = [
  "घर", "जल", "फल", "कमल", "सड़क", "बगीचा", "दिन", "रात", "पानी", "समय",
  "माता", "पिता", "भाई", "बहन", "नाम", "काम", "शहर", "गाँव", "पेड़", "पौधा",
  "हवा", "आसमान", "किताब", "कलम", "कागज", "मेला", "खेल", "गीत", "बात", "बातचीत",
  "खाना", "पीना", "सोना", "उठना", "चलना", "दौड़ना", "हँसना", "रोना", "पढ़ना", "लिखना",
  "सवेरा", "शाम", "सूरज", "चाँद", "तारा", "फूल", "पत्ता", "नदी", "तालाब", "पहाड़",
  "रास्ता", "गाड़ी", "दुकान", "बाजार", "दोस्त", "मित्र", "प्यार", "खुशी", "आवाज", "रंग",
  "लाल", "नीला", "पीला", "हरा", "सफेद", "काला", "नया", "पुराना", "अच्छा", "मीठा",
  "सच्चा", "छोटा", "बड़ा", "गरम", "ठंडा", "भारी", "हल्का", "दूर", "पास", "यहाँ",
  "वहाँ", "कहाँ", "कब", "कैसे", "क्यों", "आज", "कल", "परसों", "रोज", "हमेशा",
  "सदा", "सब", "कुछ", "कोई", "थोड़ा", "ज्यादा", "पहला", "दूसरा", "सीधा", "सरल",
  "सुख", "दुख", "मन", "तन", "वन", "धन", "रथ", "पथ", "खत", "छत",
  "सच", "झूठ", "मीत", "प्रीत", "रीति", "नीति", "दीपक", "माटी", "रोटी", "दूध"
];

export const HINDI_INTERMEDIATE_WORDS = [
  "नमस्ते", "विद्यालय", "प्रज्ञा", "सत्य", "धर्म", "कर्म", "ज्ञान", "आनंद", "प्रकाश", "शांति",
  "संस्कृति", "सुंदर", "जीवन", "संसार", "विश्वास", "सफलता", "परिश्रम", "सम्मान", "प्रकृति", "विज्ञान",
  "इतिहास", "साहित्य", "कविता", "कहानी", "संदेश", "प्रयास", "संकल्प", "विकास", "समाज", "देश",
  "भारत", "स्वतंत्रता", "गौरव", "प्रगति", "अहिंसा", "सद्भावना", "सहयोग", "मित्रता", "संवाद", "प्रेरणा",
  "उत्साह", "हौसला", "साहस", "शक्ति", "भक्ति", "मुक्ति", "न्याय", "समानता", "एकता", "समृद्धि",
  "पर्यावरण", "सुरक्षा", "संसाधन", "प्रणाली", "प्रक्रिया", "अनुभव", "भावना", "विचार", "कल्पना", "सृजन",
  "अभ्यास", "कौशल", "योग्यता", "क्षमता", "सम्भावना", "अवसर", "लक्ष्य", "मार्ग", "दृष्टि", "उद्देश्य",
  "संतुलन", "धैर्य", "विनम्रता", "दया", "करुणा", "ममता", "सहानुभूति", "स्वीकृति", "परिवर्तन", "अध्ययन",
  "शिक्षण", "प्रशिक्षण", "नेतृत्व", "आदर्श", "चरित्र", "संस्कार", "परंपरा", "आधुनिकता", "सकारात्मक", "जागरूकता",
  "प्रसन्नता", "सद्गुण", "सदाचार", "उदारता", "कल्याण", "निष्ठा", "कर्तव्यनिष्ठ", "साधना", "तपस्या", "प्रतिभा",
  "योगदान", "उपलब्धि", "निर्णय", "दृढ़ता", "समीक्षा", "उद्घाटन", "समाधान", "साक्षात्कार", "संबोधन", "परिणाम"
];

export const HINDI_ADVANCED_WORDS = [
  "कर्तव्य", "स्वातंत्र्य", "संयुक्ताक्षर", "उज्ज्वल", "दृष्टिकोण", "सामर्थ्य", "आत्मनिर्भरता", "उत्तरदायित्व", "पारदर्शिता", "अखंडता",
  "सहानुभूति", "विश्वसनीयता", "प्रतिबद्धता", "सहानुभूतिक", "परिपक्वता", "सहिष्णुता", "आत्मविश्वास", "संवेदनशीलता", "परिष्कार", "सर्वोत्कृष्ट",
  "अद्वितीय", "अपरिहार्य", "यथार्थवादी", "सृजनात्मकता", "प्रोत्साहन", "सशक्तिकरण", "प्रतिस्पर्धा", "दूरदर्शिता", "पुनरुत्थान", "समन्वय",
  "आध्यात्मिक", "दार्शनिक", "वैज्ञानिक", "सांस्कृतिक", "ऐतिहासिक", "पारिस्थितिकी", "जैवविविधता", "सूक्ष्मदर्शी", "अंतरिक्ष", "खगोलशास्त्र",
  "अंतर्राष्ट्रीय", "सर्वसमावेशी", "प्रामाणिकता", "आनुवंशिकी", "तार्किक", "विश्लेषण", "रूपांतरण", "परिणामस्वरूप", "महत्वाकांक्षा", "सर्वोपरि",
  "अनिवार्यता", "प्रायोगिक", "अभिनव", "कार्यान्वयन", "पुनर्मूल्यांकन", "परिप्रेक्ष्य", "सद्भावपूर्ण", "अभूतपूर्व", "न्यायसंगत", "लोकतांत्रिक",
  "अंतरदृष्टि", "संवेगात्मक", "परिष्कृत", "आत्मसात", "सार्वभौमिक", "प्रतिध्वनि", "सामंजस्य", "तत्वमीमांसा", "ज्ञानमीमांसा", "अनुसंधान",
  "परोपकार", "सर्वधर्मसमभाव", "विश्वबंधुत्व", "स्वावलंबन", "आत्मसंयम", "अनुशासन", "सहानुभूतिपूर्ण", "वैविध्यपूर्ण", "सशक्त", "गौरवान्वित",
  "उल्लेखनीय", "अविस्मरणीय", "अतिशयोक्ति", "प्रत्युत्पन्नमतित्व", "सद्भावनापूर्ण", "जिज्ञासा", "तत्ववेत्ता", "परमार्थ", "सर्वकल्याण", "दीर्घकालिक",
  "अतुलनीय", "अनुकरणीय", "यथार्थपरक", "निःस्वार्थ", "कृतज्ञता", "शुभकामना", "शुभकामनाएँ", "सौहार्द", "सहअस्तित्व", "सत्याग्रह"
];

// ---------------------------------------------------------------------------
// 2. Structured Drills, Sentences, Paragraphs & Quotes
// ---------------------------------------------------------------------------

export const HINDI_LIBRARY_PASSAGES = [
  // --- Beginner Sentences ---
  {
    id: "sent-beg-1",
    category: "sentences",
    difficulty: "beginner",
    length: "short",
    title: "सरल वाक्य - १",
    text: "सत्य बोलना बहुत अच्छा गुण है। हम प्रतिदिन विद्यालय जाते हैं।"
  },
  {
    id: "sent-beg-2",
    category: "sentences",
    difficulty: "beginner",
    length: "short",
    title: "सरल वाक्य - २",
    text: "सूरज पूर्व दिशा से उगता है। चिड़िया मधुर गीत गाती है।"
  },
  {
    id: "sent-beg-3",
    category: "sentences",
    difficulty: "beginner",
    length: "medium",
    title: "सरल वाक्य - ३",
    text: "पेड़ हमें ताजी हवा और मीठे फल देते हैं। हमें पेड़ों की रक्षा करनी चाहिए।"
  },
  {
    id: "sent-beg-4",
    category: "sentences",
    difficulty: "beginner",
    length: "medium",
    title: "सरल वाक्य - ४",
    text: "माता और पिता का आदर करना हमारा पहला धर्म है। वे हमें सही राह दिखाते हैं।"
  },

  // --- Intermediate Sentences ---
  {
    id: "sent-int-1",
    category: "sentences",
    difficulty: "intermediate",
    length: "medium",
    title: "मध्यम वाक्य - १",
    text: "कठिन परिश्रम ही सफलता की सच्ची कुंजी है। निरंतर अभ्यास से हर मुश्किल कार्य आसान हो जाता है।"
  },
  {
    id: "sent-int-2",
    category: "sentences",
    difficulty: "intermediate",
    length: "medium",
    title: "मध्यम वाक्य - २",
    text: "समय का सही सदुपयोग करने वाला व्यक्ति जीवन में सदा प्रगति करता है।"
  },
  {
    id: "sent-int-3",
    category: "sentences",
    difficulty: "intermediate",
    length: "long",
    title: "मध्यम वाक्य - ३",
    text: "सच्चा मित्र वही है जो सुख और दुख दोनों में बराबर साथ निभाता है। मित्रता में विश्वास और निष्ठा का होना अत्यंत आवश्यक है।"
  },

  // --- Advanced Sentences ---
  {
    id: "sent-adv-1",
    category: "sentences",
    difficulty: "advanced",
    length: "long",
    title: "उन्नत वाक्य - १",
    text: "आत्मनिर्भरता केवल आर्थिक समृद्धि का प्रतीक नहीं, अपितु आत्मसम्मान और स्वावलंबन का आधारभूत स्तंभ भी है।"
  },
  {
    id: "sent-adv-2",
    category: "sentences",
    difficulty: "advanced",
    length: "long",
    title: "उन्नत वाक्य - २",
    text: "पारदर्शिता और उत्तरदायित्व किसी भी सुदृढ़ लोकतांत्रिक व्यवस्था की अनिवार्य कसौटी हैं, जो समाज में विश्वास को बनाए रखती हैं।"
  },

  // --- Matra Drills ---
  {
    id: "drill-matra-aa",
    category: "matra_drills",
    difficulty: "beginner",
    length: "short",
    title: "मात्रा अभ्यास - आ (ा)",
    text: "माता पिता राजा बाजा खाना गाना माला ताला दाल चावल पाठशाला"
  },
  {
    id: "drill-matra-i",
    category: "matra_drills",
    difficulty: "beginner",
    length: "short",
    title: "मात्रा अभ्यास - इ (ि) एवं ई (ी)",
    text: "दिन रात किसान किताब किरण दिया दीपक पानी मछली तितली मीठी खीर"
  },
  {
    id: "drill-matra-u",
    category: "matra_drills",
    difficulty: "beginner",
    length: "short",
    title: "मात्रा अभ्यास - उ (ु) एवं ऊ (ू)",
    text: "गुलाब जामुन चतुर सुथार धूप सूरज फूल तरबूज भालू दूध झूला"
  },
  {
    id: "drill-matra-e",
    category: "matra_drills",
    difficulty: "beginner",
    length: "short",
    title: "मात्रा अभ्यास - ए (े) एवं ऐ (ै)",
    text: "केला सेब पेड़ खेत मेला बैल मैदान पैदल सैनिक कैसा पैसा"
  },
  {
    id: "drill-matra-o",
    category: "matra_drills",
    difficulty: "beginner",
    length: "short",
    title: "मात्रा अभ्यास - ओ (ो) एवं औ (ौ)",
    text: "मोर तोता कोट ढोलक पौधा नौका खिलौना मौसम दौलत चौपाल"
  },

  // --- Conjunct / Samyuktakshar Drills ---
  {
    id: "drill-conj-1",
    category: "conjunct_drills",
    difficulty: "intermediate",
    length: "medium",
    title: "संयुक्ताक्षर अभ्यास - १",
    text: "क्या क्यारी व्याकरण त्याग न्याय ध्यान प्यार प्यास प्याला बच्चा सच्चा कच्चा"
  },
  {
    id: "drill-conj-2",
    category: "conjunct_drills",
    difficulty: "intermediate",
    length: "medium",
    title: "संयुक्ताक्षर अभ्यास - २",
    text: "नमस्ते पुस्तक रास्ता सस्ता अच्छा गुच्छा मक्खन मक्खी पक्का चक्का पत्ता उत्तर"
  },
  {
    id: "drill-conj-3",
    category: "conjunct_drills",
    difficulty: "advanced",
    length: "medium",
    title: "जटिल संयुक्ताक्षर - ३",
    text: "स्त्री स्वाधीनता स्वातंत्र्य स्वास्थ्य कर्तव्य उज्ज्वल प्रज्ञा विद्यार्थी द्वंद्व आश्चर्य"
  },

  // --- Nasalization & Visarga (Anusvara, Chandrabindu, Visarga) ---
  {
    id: "drill-nasal-1",
    category: "nasal_drills",
    difficulty: "intermediate",
    length: "medium",
    title: "अनुस्वार एवं चंद्रबिंदु अभ्यास",
    text: "गंगा चंचल पतंग रंग आनंद आँख चाँद दाँत गाँव हँसना कुआँ बूँद ऊँट"
  },
  {
    id: "drill-visarga-1",
    category: "nasal_drills",
    difficulty: "intermediate",
    length: "medium",
    title: "विसर्ग अभ्यास",
    text: "अतः प्रातः स्वतः फलतः संभवतः क्रमशः मूलतः साधारणतः अंततः दुःख"
  },

  // --- Punctuation and Numerals Drill ---
  {
    id: "drill-punct-num",
    category: "punctuation_numerals",
    difficulty: "intermediate",
    length: "medium",
    title: "विराम चिह्न एवं देवनागरी अंक",
    text: "वर्ष २०२६ में भारत ने १० नए उपग्रह छोड़े। सत्यमेव जयते। शुभम् भवतु॥"
  },
  {
    id: "drill-punct-dialogue",
    category: "punctuation_numerals",
    difficulty: "advanced",
    length: "long",
    title: "संवाद एवं उद्धरण चिह्न",
    text: "गुरु ने शिष्य से कहा, \"धैर्य और विनम्रता ही ज्ञान के दो प्रमुख नेत्र हैं।\" शिष्य ने उत्तर दिया, \"मैं सदैव इन वचनों का पालन करूँगा।\""
  },

  // --- Short Paragraphs ---
  {
    id: "para-short-1",
    category: "short_paragraphs",
    difficulty: "beginner",
    length: "medium",
    title: "हमारा बगीचा",
    text: "हमारे घर के सामने एक सुंदर बगीचा है। उसमें गुलाब, चमेली और गेंदे के रंग-बिरंगे फूल खिले हैं। सुबह के समय ठंडी हवा चलती है और तितलियाँ फूलों पर मँडराती हैं।"
  },
  {
    id: "para-short-2",
    category: "short_paragraphs",
    difficulty: "intermediate",
    length: "medium",
    title: "पुस्तकालय का महत्व",
    text: "पुस्तकालय ज्ञान का अथाह भंडार होता है। यहाँ बैठकर अध्ययन करने से हमारी एकाग्रता और सोचने की शक्ति बढ़ती है। पुस्तकें हमारी सच्ची और निष्कपट मित्र होती हैं।"
  },
  {
    id: "para-short-3",
    category: "short_paragraphs",
    difficulty: "advanced",
    length: "medium",
    title: "प्रकृति और मानव",
    text: "प्रकृति और मानव का संबंध आदिकाल से अत्यंत घनिष्ठ रहा है। जब मानव ने प्रकृति के नियमों का सम्मान किया, तब सभ्यता फली-फूली। पर्यावरण संरक्षण आज के युग की सबसे बड़ी प्राथमिकता है।"
  },

  // --- Long Paragraphs ---
  {
    id: "para-long-1",
    category: "long_paragraphs",
    difficulty: "intermediate",
    length: "long",
    title: "समय प्रबंधन की शक्ति",
    text: "समय संसार की सबसे मूल्यवान वस्तु है। धन खो जाने पर पुनः कमाया जा सकता है, स्वास्थ्य बिगड़ने पर उपचार से ठीक हो सकता है, किंतु बीता हुआ एक क्षण भी वापस नहीं लाया जा सकता। जो व्यक्ति समय की कद्र करता है, समय भी उसे सफलता के सर्वोच्च शिखर पर पहुँचा देता है। दैनिक जीवन में एक नियमित दिनचर्या बनाकर कार्य करने से मानसिक तनाव दूर होता है और कार्यकुशलता में अभूतपूर्व वृद्धि होती है।"
  },
  {
    id: "para-long-2",
    category: "long_paragraphs",
    difficulty: "advanced",
    length: "extra-long",
    title: "डिजिटल भारत और युवा शक्ति",
    text: "इक्कीसवीं सदी में भारत डिजिटल क्रांति के एक नए और स्वर्णिम युग में प्रवेश कर चुका है। आज देश का युवा तकनीकी नवाचार, सूचना प्रौद्योगिकी और उद्यमिता के क्षेत्र में वैश्विक स्तर पर अपनी विशिष्ट पहचान बना रहा है। सुदूर ग्रामीण अंचलों तक इंटरनेट और डिजिटल सेवाओं की सहज पहुँच ने शिक्षा, स्वास्थ्य और वित्तीय समावेशन को लोकतांत्रिक स्वरूप प्रदान किया है। जब देश की युवा शक्ति अपने ज्ञान, सामर्थ्य और रचनात्मकता को समाज के समग्र उत्थान के लिए समर्पित करती है, तब राष्ट्र निर्माण की यात्रा अत्यंत तीव्र और सुदृढ़ हो जाती है।"
  },

  // --- Quotes & Literary Passages ---
  {
    id: "quote-hi-1",
    category: "quotes",
    difficulty: "intermediate",
    length: "short",
    title: "कबीर वाणी",
    text: "काल करे सो आज कर, आज करे सो अब। पल में परलय होएगी, बहुरि करेगा कब॥",
    author: "संत कबीर"
  },
  {
    id: "quote-hi-2",
    category: "quotes",
    difficulty: "intermediate",
    length: "short",
    title: "स्वामी विवेकानंद का संदेश",
    text: "उठो, जागो और तब तक मत रुको जब तक कि लक्ष्य की प्राप्ति न हो जाए।",
    author: "स्वामी विवेकानंद"
  },
  {
    id: "quote-hi-3",
    category: "quotes",
    difficulty: "advanced",
    length: "medium",
    title: "दिनकर का काव्य विचार",
    text: "सच है, विपत्ति जब आती है, कायर को ही दहलाती है, सूरमा नहीं विचलित होते, क्षण एक नहीं धीरज खोते।",
    author: "रामधारी सिंह 'दिनकर'"
  },
  {
    id: "quote-hi-4",
    category: "quotes",
    difficulty: "intermediate",
    length: "medium",
    title: "मुंशी प्रेमचंद का विचार",
    text: "विपत्ति से बढ़कर अनुभव सिखाने वाला कोई दूसरा विद्यालय आज तक इस संसार में नहीं खुला है।",
    author: "मुंशी प्रेमचंद"
  },
  {
    id: "quote-hi-5",
    category: "quotes",
    difficulty: "beginner",
    length: "short",
    title: "महात्मा गांधी का विचार",
    text: "सत्य और अहिंसा मेरे ईश्वर हैं। प्रेम की शक्ति से पूरे संसार को जीता जा सकता है।",
    author: "महात्मा गांधी"
  },

  // --- General Knowledge & Educational ---
  {
    id: "edu-gk-1",
    category: "educational",
    difficulty: "intermediate",
    length: "medium",
    title: "सौरमंडल की संरचना",
    text: "हमारे सौरमंडल के केंद्र में सूर्य स्थित है, जो ऊर्जा और प्रकाश का मुख्य स्रोत है। पृथ्वी सूर्य से दूरी के क्रम में तीसरा ग्रह है और अब तक ज्ञात एकमात्र खगोलीय पिंड है जहाँ जीवन फल-फूल रहा है।"
  },
  {
    id: "edu-gk-2",
    category: "educational",
    difficulty: "advanced",
    length: "long",
    title: "हिमालय और भारत की जलवायु",
    text: "हिमालय पर्वतमाला केवल प्राकृतिक सौंदर्य का प्रतीक नहीं है, बल्कि यह भारत की जलवायु का प्रमुख निर्धारक भी है। उत्तर से आने वाली अत्यधिक बर्फीली हवाओं को रोककर यह भारतीय उपमहाद्वीप को शीत मरुस्थल बनने से बचाता है और मानसूनी पवनों को रोककर प्रचुर वर्षा कराता है।"
  },

  // --- Common Words Drills ---
  {
    id: "common-words-beg",
    category: "common_words",
    difficulty: "beginner",
    length: "short",
    title: "सामान्य शब्द - सरल",
    text: "घर जल फल कमल सड़क बगीचा दिन रात पानी समय माता पिता भाई बहन नाम काम शहर गाँव पेड़ पौधा"
  },
  {
    id: "common-words-int",
    category: "common_words",
    difficulty: "intermediate",
    length: "medium",
    title: "सामान्य शब्द - मध्यम",
    text: "नमस्ते विद्यालय प्रज्ञा सत्य धर्म कर्म ज्ञान आनंद प्रकाश शांति संस्कृति सुंदर जीवन संसार विश्वास सफलता परिश्रम सम्मान प्रकृति विज्ञान"
  },
  {
    id: "common-words-adv",
    category: "common_words",
    difficulty: "advanced",
    length: "medium",
    title: "सामान्य शब्द - कठिन",
    text: "कर्तव्य स्वातंत्र्य संयुक्ताक्षर उज्ज्वल दृष्टिकोण सामर्थ्य आत्मनिर्भरता उत्तरदायित्व पारदर्शिता अखंडता सहानुभूति विश्वसनीयता प्रतिबद्धता परिपक्वता सहिष्णुता आत्मविश्वास"
  }
];

// Pre-populate words array on each passage for high-performance direct access
HINDI_LIBRARY_PASSAGES.forEach(p => {
  p.words = p.text.trim().split(/\s+/).filter(w => w.length > 0);
});

// ---------------------------------------------------------------------------
// 3. Helper Query Functions
// ---------------------------------------------------------------------------

export class HindiLibrary {
  /**
   * Get filtered passages from the library
   * @param {Object} filters
   * @param {string} [filters.difficulty] - 'all' | 'beginner' | 'intermediate' | 'advanced'
   * @param {string} [filters.category] - 'all' | 'sentences' | 'matra_drills' | 'conjunct_drills' | 'nasal_drills' | 'punctuation_numerals' | 'short_paragraphs' | 'long_paragraphs' | 'quotes' | 'educational'
   * @param {string} [filters.length] - 'all' | 'short' | 'medium' | 'long' | 'extra-long'
   * @returns {Array}
   */
  static getPassages(filters = {}) {
    const {
      difficulty = "all",
      category = "all",
      length = "all"
    } = filters;

    return HINDI_LIBRARY_PASSAGES.filter(p => {
      if (difficulty !== "all" && p.difficulty !== difficulty) return false;
      if (category !== "all" && p.category !== category) return false;
      if (length !== "all" && p.length !== length) return false;
      return true;
    });
  }

  /**
   * Select a random passage matching filters
   * @param {Object} filters
   * @returns {{ words: string[], quoteAuthor?: string, title?: string, category?: string, difficulty?: string }}
   */
  static getRandomPassage(filters = {}) {
    const matched = this.getPassages(filters);
    const pool = matched.length > 0 ? matched : HINDI_LIBRARY_PASSAGES;
    const selected = pool[Math.floor(Math.random() * pool.length)];

    return {
      words: selected.text.trim().split(/\s+/).filter(w => w.length > 0),
      quoteAuthor: selected.author || null,
      title: selected.title,
      category: selected.category,
      difficulty: selected.difficulty
    };
  }

  /**
   * Generate a batch of Hindi words from word pools
   * @param {number} count
   * @param {string} [difficulty='beginner'] - 'beginner' | 'intermediate' | 'advanced'
   * @returns {string[]}
   */
  static generateWords(count = 25, difficulty = "beginner") {
    let pool = HINDI_BEGINNER_WORDS;
    if (difficulty === "intermediate") pool = HINDI_INTERMEDIATE_WORDS;
    else if (difficulty === "advanced") pool = HINDI_ADVANCED_WORDS;

    const words = [];
    for (let i = 0; i < count; i++) {
      words.push(pool[Math.floor(Math.random() * pool.length)]);
    }
    return words;
  }
}
