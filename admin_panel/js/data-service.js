// ============================================================
// ÖZEL APP YÖNETİM & ÖĞRETMEN PORTALI - CANLI VERİ SERVİSİ
// ============================================================
// Google Firebase Firestore (ozel-app-4ee23) üzerinden 7/24
// dünyanın her yerinden kesintisiz canlı senkronizasyon sağlar.

const firebaseConfig = {
  apiKey: "AIzaSyDCuy-5UBSWONW7X8TGr7O-hBGLfCUY9Nw",
  authDomain: "ozel-app-4ee23.firebaseapp.com",
  projectId: "ozel-app-4ee23",
  storageBucket: "ozel-app-4ee23.firebasestorage.app",
  messagingSenderId: "1038449522306",
  appId: "1:1038449522306:web:f30d07fa7167f5bb1de69b",
  measurementId: "G-FTDPXTXGHM"
};

class PanelDataService {
  constructor() {
    this.apiBase = window.location.origin;
    this.students = [];
    this.teachers = [];
    this.forms = [];
    this.recipes = [];
    this.tasks = [];
    this.appModules = this._getDefaultAppModules();
    this.activeRole = 'admin';
    this.activeTeacherId = '';
    this.isLiveConnected = false;
    this.db = null;

    this._loadLocalAppModules();
    this._initFirebase();
    this._initLiveStream();
    this.loadAllFromApi();
  }

  _getDefaultAppModules() {
    return {
      "games": [
            {
                  "id": "game_1",
                  "title": "Kart Eşleştirme",
                  "desc": "Aynı sembolleri ve duyguları bulma oyunu.",
                  "tag": "Hafıza & Dikkat",
                  "icon": "🃏",
                  "color": "#9333ea",
                  "difficulty": "Kolay",
                  "targetUrl": "",
                  "isActive": true
            },
            {
                  "id": "game_2",
                  "title": "Renk ve Şekil Bulmaca",
                  "desc": "Doğru renk ve şekilleri eşleştir.",
                  "tag": "Görsel Algı",
                  "icon": "🔷",
                  "color": "#4f46e5",
                  "difficulty": "Kolay",
                  "targetUrl": "",
                  "isActive": true
            },
            {
                  "id": "game_3",
                  "title": "Duygu Tahmin Etme",
                  "desc": "Yüz ifadelerinden duyguyu tahmin et.",
                  "tag": "Sosyal Gelişim",
                  "icon": "😊",
                  "color": "#d97706",
                  "difficulty": "Orta",
                  "targetUrl": "",
                  "isActive": true
            },
            {
                  "id": "game_4",
                  "title": "Sesli Kelime Yakalama",
                  "desc": "Duyduğun kelimenin resmine dokun.",
                  "tag": "İşitsel Dikkat",
                  "icon": "🔊",
                  "color": "#16a34a",
                  "difficulty": "Kolay",
                  "targetUrl": "",
                  "isActive": true
            }
      ],
      "socialStories": [],
      "disasterCourses": [
            {
                  "id": "deprem",
                  "title": "Deprem Eğitimi",
                  "shortTitle": "DEPREM",
                  "description": "Sarsıntı anında ne yapmalısın? Çök - Kapan - Tutun hareketi.",
                  "icon": "🛡️",
                  "color": "#d97706",
                  "moodleUrl": "https://afadotizmdown.ogu.edu.tr/moodle/course/view.php?id=2&section=2",
                  "youtubeUrl": "https://www.youtube.com/results?search_query=AFAD+özel+gereksinimli+bireyler+deprem+çök+kapan+tutun",
                  "uploadedVideoUrl": "",
                  "uploadedVideoName": "",
                  "bookPages": [
                        {
                              "pageNumber": 1,
                              "title": "Deprem Başladığında Sakin Ol",
                              "text": "Yerin sallandığını hissettiğinde korkma, derin nefes al. Panikle koşma ve balkona ya da merdivenlere koşma.",
                              "imageAsset": "assets/images/disaster_dict/page_7_img_1.png",
                              "tip": "Sakin kalmak ve doğru yere geçmek seni korur."
                        },
                        {
                              "pageNumber": 2,
                              "title": "1. Adım: ÇÖK!",
                              "text": "Sağlam bir koltuk, kanepe veya dayanıklı bir masanın yanına dizlerinin üstüne çök.",
                              "imageAsset": "assets/images/disaster_dict/page_32_img_1.png",
                              "tip": "Ayakta kalma, hemen yere çökmelisin."
                        },
                        {
                              "pageNumber": 3,
                              "title": "2. Adım: KAPAN!",
                              "text": "Başını ve enseni iki elinle veya bir yastıkla kapat. Hedefini olabildiğince küçült.",
                              "imageAsset": "assets/images/disaster_dict/page_32_img_1.png",
                              "tip": "Başını korumak en önemli kuraldır."
                        },
                        {
                              "pageNumber": 4,
                              "title": "3. Adım: TUTUN!",
                              "text": "Sarsıntı tamamen bitene kadar sağlam eşyaya tutun. Asla asansöre binme!",
                              "imageAsset": "assets/images/disaster_dict/page_31_img_0.png",
                              "tip": "Asansör kullanmak tehlikelidir!"
                        },
                        {
                              "pageNumber": 5,
                              "title": "Toplanma Alanına Çık",
                              "text": "Sarsıntı durduktan sonra acil durum çantanı al, merdivenlerden sakince inerek açık toplanma alanına git.",
                              "imageAsset": "assets/images/disaster_dict/page_36_img_0.png",
                              "tip": "Güvenli açık alanda büyüklerini bekle."
                        }
                  ]
            },
            {
                  "id": "yangin",
                  "title": "Yangın Eğitimi",
                  "shortTitle": "YANGIN",
                  "description": "Duman ve alev gördüğünde ne yapmalısın? Eğilerek güvenli tahliye.",
                  "icon": "🔥",
                  "color": "#ea580c",
                  "moodleUrl": "https://afadotizmdown.ogu.edu.tr/moodle/course/view.php?id=2&section=3",
                  "youtubeUrl": "https://www.youtube.com/results?search_query=AFAD+özel+gereksinimli+bireyler+yangın+tahliye",
                  "uploadedVideoUrl": "",
                  "uploadedVideoName": "",
                  "bookPages": [
                        {
                              "pageNumber": 1,
                              "title": "Yangın Gördüğünde Haber Ver",
                              "text": "Alev veya duman gördüğünde hemen büyüklerine haber ver veya yangın alarm butonuna bas. 112 İtfaiyeyi ara.",
                              "imageAsset": "assets/images/disaster_dict/page_12_img_0.png",
                              "tip": "Yangına kendin müdahale etme, yardım çağır."
                        },
                        {
                              "pageNumber": 2,
                              "title": "Dumanı İçine Çekme!",
                              "text": "Duman yukarı çıkar. Bu yüzden yere yakın kal, dizlerinin ve ellerinin üzerinde eğilerek ilerle.",
                              "imageAsset": "assets/images/disaster_dict/page_33_img_0.png",
                              "tip": "Yere yakın hava daha temizdir."
                        },
                        {
                              "pageNumber": 3,
                              "title": "Ağzını ve Burnunu Kapat",
                              "text": "Islak ya da kuru bir bezle veya tişörtünle ağzını ve burnunu kapatarak nefes al.",
                              "imageAsset": "assets/images/disaster_dict/page_33_img_0.png",
                              "tip": "Duman ciğerlerini rahatsız etmesin."
                        },
                        {
                              "pageNumber": 4,
                              "title": "Acil Çıkış ve Merdivenleri Kullan",
                              "text": "Asansöre kesinlikle binme! Yangın merdiveni veya acil çıkış kapısından hızlıca dışarı çık.",
                              "imageAsset": "assets/images/disaster_dict/page_16_img_0.png",
                              "tip": "Acil çıkış kapıları yeşil tabelayla gösterilir."
                        },
                        {
                              "pageNumber": 5,
                              "title": "İtfaiye ve Toplanma Alanı",
                              "text": "Binadan çıktıktan sonra toplanma alanında bekle. İtfaiyeciler gelip yangını söndürecektir.",
                              "imageAsset": "assets/images/disaster_dict/page_40_img_0.png",
                              "tip": "İtfaiyeciler üzerinde itfaiye yazan üniforma giyer."
                        }
                  ]
            },
            {
                  "id": "sel",
                  "title": "Sel Eğitimi",
                  "shortTitle": "SEL",
                  "description": "Aşırı yağmur ve su baskınında ne yapmalısın? Yüksek yere geçiş.",
                  "icon": "💧",
                  "color": "#0284c7",
                  "moodleUrl": "https://afadotizmdown.ogu.edu.tr/moodle/course/view.php?id=2&section=4",
                  "youtubeUrl": "https://www.youtube.com/results?search_query=AFAD+sel+afeti+özel+gereksinimli+eğitim",
                  "uploadedVideoUrl": "",
                  "uploadedVideoName": "",
                  "bookPages": [
                        {
                              "pageNumber": 1,
                              "title": "Sel ve Su Baskını",
                              "text": "Çok fazla yağmur yağdığında caddeler ve sokaklar suyla dolabilir. Buna sel denir.",
                              "imageAsset": "assets/images/disaster_dict/page_10_img_0.png",
                              "tip": "Su hızla yükselebilir, dikkatli ol."
                        },
                        {
                              "pageNumber": 2,
                              "title": "Su Birikintisine Girme!",
                              "text": "Yerdeki çamurlu ve kirli suların içine asla girme ve suyun derinliğini tahmin etmeye çalışma.",
                              "imageAsset": "assets/images/disaster_dict/page_26_img_1.png",
                              "tip": "Akıntı seni veya eşyalarını sürükleyebilir."
                        },
                        {
                              "pageNumber": 3,
                              "title": "Hemen Yüksek Bir Yere Çık",
                              "text": "Bulunduğun alandaki en yüksek tepeye veya binanın üst katlarına güvenle çık.",
                              "imageAsset": "assets/images/disaster_dict/page_30_img_1.png",
                              "tip": "Sel sırasında yüksek yerlerde güvende olursun."
                        },
                        {
                              "pageNumber": 4,
                              "title": "Elektrik Tellerinden Uzak Dur",
                              "text": "Kopan elektrik kabloları veya elektrik direklerine sakın dokunma, hemen uzaklaş.",
                              "imageAsset": "assets/images/disaster_dict/page_44_img_0.png",
                              "tip": "Su elektriği iletir, elektrik tehlikelidir!"
                        },
                        {
                              "pageNumber": 5,
                              "title": "Kurtarma Ekiplerini Bekle",
                              "text": "Yüksek ve güvenli yerde bekle. AFAD ve kurtarma ekipleri bot veya helikopterle yardımına gelecektir.",
                              "imageAsset": "assets/images/disaster_dict/page_25_img_0.png",
                              "tip": "112 Acil Yardım numarasını arayabilirsin."
                        }
                  ]
            },
            {
                  "id": "trafik_kazasi",
                  "title": "Trafik Kazası Eğitimi",
                  "shortTitle": "TRAFİK KAZASI",
                  "description": "Kaza anında ne yapmalısın? Güvenli bölgede kalma ve 112 çağrısı.",
                  "icon": "🚗",
                  "color": "#7c3aed",
                  "moodleUrl": "https://afadotizmdown.ogu.edu.tr/moodle/course/view.php?id=2&section=5",
                  "youtubeUrl": "https://www.youtube.com/results?search_query=özel+gereksinimli+bireyler+trafik+kazası+güvenlik",
                  "uploadedVideoUrl": "",
                  "uploadedVideoName": "",
                  "bookPages": [
                        {
                              "pageNumber": 1,
                              "title": "Kaza Anında Sakin Ol",
                              "text": "Araba ya da otobüs bir şeye çarptığında sakin kal. Hemen emniyet kemerini çözüp araçtan inmeye çalışma.",
                              "imageAsset": "assets/images/disaster_dict/page_13_img_0.png",
                              "tip": "Önce etrafının güvenli olduğundan emin ol."
                        },
                        {
                              "pageNumber": 2,
                              "title": "Yol Kenarına / Kaldırıma Geç",
                              "text": "Arabadan güvenle indiğinde asla yolun ortasında durma. Kaldırıma veya bariyerlerin arkasına geç.",
                              "imageAsset": "assets/images/disaster_dict/page_34_img_0.png",
                              "tip": "Gelen diğer arabalara karşı güvende kal."
                        },
                        {
                              "pageNumber": 3,
                              "title": "112 Acil Çağrı Merkezini Ara",
                              "text": "Telefonun varsa 112’yi ara ve kazanın yerini söyle. Yanındaki yetişkinlerden yardım iste.",
                              "imageAsset": "assets/images/disaster_dict/page_16_img_1.png",
                              "tip": "112 numarası ambulans ve polisi hemen yönlendirir."
                        },
                        {
                              "pageNumber": 4,
                              "title": "Yaralılara Sağlık Ekibi Gelir",
                              "text": "Eğer birisi yaralandıysa sağlık personeli ve ambulans gelene kadar onu gereksiz hareket ettirme.",
                              "imageAsset": "assets/images/disaster_dict/page_42_img_0.png",
                              "tip": "Ambulans yaralıları hızla hastaneye götürür."
                        },
                        {
                              "pageNumber": 5,
                              "title": "Polis ve Sağlık Ekiplerine Güven",
                              "text": "Olay yerine gelen polis ve sağlık görevlilerine ailene ait telefon numarasını ver.",
                              "imageAsset": "assets/images/disaster_dict/page_41_img_0.png",
                              "tip": "Polis ve sağlıkçılar senin güvenliğini sağlar."
                        }
                  ]
            },
            {
                  "id": "kaybolma",
                  "title": "Kaybolma Eğitimi",
                  "shortTitle": "KAYBOLMA",
                  "description": "Nerede olduğunu bilmediğinde ne yapmalısın? 3 temel güvenlik adımı.",
                  "icon": "📍",
                  "color": "#dc2626",
                  "moodleUrl": "https://afadotizmdown.ogu.edu.tr/moodle/course/view.php?id=2&section=6",
                  "youtubeUrl": "https://www.youtube.com/results?search_query=özel+gereksinimli+kaybolduğunda+ne+yapmalı",
                  "uploadedVideoUrl": "",
                  "uploadedVideoName": "",
                  "bookPages": [
                        {
                              "pageNumber": 1,
                              "title": "Nerede Olduğunu Bilmediğinde",
                              "text": "Aileni veya öğretmenini kaybettiğinde korkma. Sakin ol ve bulunduğun yerden daha uzağa koşma.",
                              "imageAsset": "assets/images/disaster_dict/page_14_img_0.png",
                              "tip": "En güvenli hareket olduğun yerde beklemektir."
                        },
                        {
                              "pageNumber": 2,
                              "title": "1. Çevredeki Dükkâna Sor",
                              "text": "Yakınında bir market, bakkal veya eczane varsa içeri gir. Görevliye adresini veya aileni aramasını söyle.",
                              "imageAsset": "assets/images/disaster_dict/page_35_img_0.png",
                              "tip": "Esnaf veya görevliler sana hemen destek olur."
                        },
                        {
                              "pageNumber": 3,
                              "title": "2. Polisten Yardım İste",
                              "text": "Çevrende polis veya zabıta üniforması giymiş birini görürsen hemen yanına git ve \"Kayboldum\" de.",
                              "imageAsset": "assets/images/disaster_dict/page_41_img_0.png",
                              "tip": "Polis seni korur ve ailene ulaştırır."
                        },
                        {
                              "pageNumber": 4,
                              "title": "3. Aileni Ara ve Konum Gönder",
                              "text": "Telefonundaki \"Aileni Ara\" butonuna basarak anne ya da babanı ara. Konumun otomatik gönderilecektir.",
                              "imageAsset": "assets/images/disaster_dict/page_34_img_1.png",
                              "tip": "Mesaj ile nerede olduğun ailene iletilir."
                        },
                        {
                              "pageNumber": 5,
                              "title": "Bulunduğun Yerden Asla Ayrılma!",
                              "text": "Aileni aradıktan sonra sakın başka yere gitme. Ailen seni aramak için oraya gelecektir.",
                              "imageAsset": "assets/images/disaster_dict/page_36_img_0.png",
                              "tip": "Olduğun yerde güvenle bekle."
                        }
                  ]
            }
      ],
      "disasterDictionary": [
            {
                  "id": "term_1",
                  "title": "Acil Çıkış",
                  "category": "GENEL TERİMLER",
                  "definition": "Acil durumlarda dışarı çıkmak için kullanılan kapıya acil çıkış denir.",
                  "imageAsset": "assets/images/disaster_dict/page_16_img_0.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_2",
                  "title": "Acil Durum Çağrısı",
                  "category": "GENEL TERİMLER",
                  "definition": "Acil durumlarda yardım istemek için yapılan telefon görüşmesine denir.",
                  "imageAsset": "assets/images/disaster_dict/page_16_img_1.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_3",
                  "title": "Acil Servis",
                  "category": "GENEL TERİMLER",
                  "definition": "Hastanede ilk tedavinin yapıldığı yere ‘acil servis’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_17_img_0.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_4",
                  "title": "AFAD",
                  "category": "GÜVENİLİR BİNALAR",
                  "definition": "Türkiye’de deprem, yangın, sel gibi doğal afetler olduğunda insanlara yardım eden kurumun adı AFAD’dır.",
                  "imageAsset": "assets/images/disaster_dict/page_37_img_0.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_5",
                  "title": "Afet",
                  "category": "GENEL TERİMLER",
                  "definition": "İnsanlara, hayvanlara ve binalara zarar veren deprem, yangın, sel gibi doğa olaylarına afet denir.",
                  "imageAsset": "assets/images/disaster_dict/page_17_img_1.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_6",
                  "title": "Afetzede",
                  "category": "GENEL TERİMLER",
                  "definition": "Afet olmuş bölgede bulunan kişilere afetzede denir.",
                  "imageAsset": "assets/images/disaster_dict/page_19_img_0.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_7",
                  "title": "Afet Müdahale Ekibi",
                  "category": "GÜVENİLİR PERSONEL",
                  "definition": "Deprem, sel ve yangın gibi doğal afetlerde insanlara yardım etmek için eğitim almış ve üniforma giyen insanlara afet müdahale ekibi denir.",
                  "imageAsset": "assets/images/disaster_dict/page_39_img_0.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_8",
                  "title": "Afet ve Acil Durum Çantası",
                  "category": "GENEL TERİMLER",
                  "definition": "Afet anında ve sonrasında kullanılacak acil durum eşyalarının olduğu çantaya denir.",
                  "imageAsset": "assets/images/disaster_dict/page_18_img_0.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_9",
                  "title": "Afet Yardım Çadırı",
                  "category": "GENEL TERİMLER",
                  "definition": "Afetlerden veya acil durumlardan sonra kısa süreli kalınan çadırlara ‘afet çadırı’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_18_img_1.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_10",
                  "title": "Ambulans",
                  "category": "GÜVENİLİR ARAÇLAR",
                  "definition": "Hasta ya da yaralı insanları hastaneye götüren özel taşıtlara ambulans denir.",
                  "imageAsset": "assets/images/disaster_dict/page_42_img_0.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_11",
                  "title": "Araba Kazası",
                  "category": "ACİL DURUMLAR",
                  "definition": "Bir aracın başka bir araca ya da bir şeye çarpmasına ‘trafik kazası’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_13_img_0.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_12",
                  "title": "Asansör",
                  "category": "GENEL TERİMLER",
                  "definition": "Binalarda yukarı ve aşağı yük veya insan taşıyan araca ‘asansör’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_19_img_1.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_13",
                  "title": "Asansörü Kullanmak Tehlikelidir!",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Afet durumlarında asansör yerine merdiven kullanmalıyız.",
                  "imageAsset": "assets/images/disaster_dict/page_31_img_0.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_14",
                  "title": "Asker",
                  "category": "GÜVENİLİR PERSONEL",
                  "definition": "Ülkemizin güvenliğini koruyan, kollarında veya omuzlarında armaların olduğu üniformalar giyen insanlara asker denir.",
                  "imageAsset": "assets/images/disaster_dict/page_39_img_1.png",
                  "firstLetter": "A"
            },
            {
                  "id": "term_15",
                  "title": "Bağırarak Yardım İsteme",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Tehlikeli bir durumda biri bize yardım edene kadar çok yüksek sesle ‘imdat’ diyerek bağırmalıyız.",
                  "imageAsset": "assets/images/disaster_dict/page_31_img_1.png",
                  "firstLetter": "B"
            },
            {
                  "id": "term_16",
                  "title": "Binalardan Uzak Durmak",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Deprem sırasında ya da depremden sonra binalardan uzak durmalıyız.",
                  "imageAsset": "assets/images/disaster_dict/page_32_img_0.png",
                  "firstLetter": "B"
            },
            {
                  "id": "term_17",
                  "title": "Bina Çökmesi",
                  "category": "GENEL TERİMLER",
                  "definition": "Bir binanın yıkılmasına ‘bina çökmesi’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_20_img_0.png",
                  "firstLetter": "B"
            },
            {
                  "id": "term_18",
                  "title": "Bodrum",
                  "category": "GENEL TERİMLER",
                  "definition": "Bir binanın zemin katının altındaki kata ‘bodrum’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_20_img_1.png",
                  "firstLetter": "B"
            },
            {
                  "id": "term_19",
                  "title": "Boğulma",
                  "category": "ACİL DURUMLAR",
                  "definition": "Nefes alınamadığı için bayılmaya veya hayati tehlikeye girmeye boğulmak denir. Denizde, havuzda, hızlı hızlı yemek yerken ya da boğazımıza bir şey kaçtığında boğulabiliriz.",
                  "imageAsset": "assets/images/disaster_dict/page_13_img_1.png",
                  "firstLetter": "B"
            },
            {
                  "id": "term_20",
                  "title": "Çığ",
                  "category": "AFETLER",
                  "definition": "Büyük bir kar kütlesinin dağdan aşağıya kaymasına ‘çığ’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_7_img_0.png",
                  "firstLetter": "Ç"
            },
            {
                  "id": "term_21",
                  "title": "Çök-Kapan-Tutun",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Deprem olduğunda: (1) Ellerinin ve dizlerinin üzerinde çökmek, (2) Başını ve boynunu bir elinle kapatmak, (3) Diğer elinle sabit bir yeri tutmak ‘çök-kapan-tutun’ demektir.",
                  "imageAsset": "assets/images/disaster_dict/page_32_img_1.png",
                  "firstLetter": "Ç"
            },
            {
                  "id": "term_22",
                  "title": "Deprem",
                  "category": "AFETLER",
                  "definition": "Yerin sallanmasına ‘deprem’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_7_img_1.png",
                  "firstLetter": "D"
            },
            {
                  "id": "term_23",
                  "title": "Dumanı İçine Çekmek Tehlikelidir!",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Bir şey yandığında duman oluşur. Dumanı içine çekme! Yere yakın kal ve eğilerek ilerle.",
                  "imageAsset": "assets/images/disaster_dict/page_33_img_0.png",
                  "firstLetter": "D"
            },
            {
                  "id": "term_24",
                  "title": "Düdük",
                  "category": "GENEL TERİMLER",
                  "definition": "Bulunduğumuz yeri belli etmek için üfleyerek yüksek ses çıkardığımız nesneye ‘düdük’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_21_img_0.png",
                  "firstLetter": "D"
            },
            {
                  "id": "term_25",
                  "title": "Elektrik Tehlikesi",
                  "category": "UYARI İŞARETLERİ",
                  "definition": "Bu işaret elektrik çarpma tehlikesi olduğunu gösterir. İşareti gördüğün yerden hemen uzak durmalısın.",
                  "imageAsset": "assets/images/disaster_dict/page_44_img_0.png",
                  "firstLetter": "E"
            },
            {
                  "id": "term_26",
                  "title": "El Feneri",
                  "category": "GENEL TERİMLER",
                  "definition": "Pille çalışan taşınabilir ışığa ‘el feneri’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_21_img_1.png",
                  "firstLetter": "E"
            },
            {
                  "id": "term_27",
                  "title": "Enkaz",
                  "category": "GENEL TERİMLER",
                  "definition": "Çökmüş bir binadan kalan parçalara ‘enkaz’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_22_img_0.png",
                  "firstLetter": "E"
            },
            {
                  "id": "term_28",
                  "title": "Fırtına",
                  "category": "AFETLER",
                  "definition": "Çok kuvvetli esen rüzgara ‘fırtına’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_8_img_0.png",
                  "firstLetter": "F"
            },
            {
                  "id": "term_29",
                  "title": "Geçici Barınak",
                  "category": "GENEL TERİMLER",
                  "definition": "Afet ve acil durumlarda evimizin dışında kaldığımız yerlere ‘geçici barınak’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_22_img_1.png",
                  "firstLetter": "G"
            },
            {
                  "id": "term_30",
                  "title": "Güvenilir Birini Bulmak",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Tehlikeli bir durum olduğunda polis, doktor ya da itfaiyeci üniforması giymiş birinin yanına gitmeliyiz.",
                  "imageAsset": "assets/images/disaster_dict/page_33_img_1.png",
                  "firstLetter": "G"
            },
            {
                  "id": "term_31",
                  "title": "Hastane",
                  "category": "GÜVENİLİR BİNALAR",
                  "definition": "Hasta veya yaralı insanların iyileştirildiği binaya hastane denir.",
                  "imageAsset": "assets/images/disaster_dict/page_37_img_1.png",
                  "firstLetter": "H"
            },
            {
                  "id": "term_32",
                  "title": "Helikopter",
                  "category": "GÜVENİLİR ARAÇLAR",
                  "definition": "Tepesinde büyük bir pervanesi olan ve kurtarma çalışmalarında kullanılan hava taşıtına helikopter denir.",
                  "imageAsset": "assets/images/disaster_dict/page_42_img_1.png",
                  "firstLetter": "H"
            },
            {
                  "id": "term_33",
                  "title": "Heyelan",
                  "category": "AFETLER",
                  "definition": "Toprağın bulunduğu yerden aşağıya kaymasına ‘heyelan’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_8_img_1.png",
                  "firstLetter": "H"
            },
            {
                  "id": "term_34",
                  "title": "İlk Yardım",
                  "category": "GENEL TERİMLER",
                  "definition": "Sağlık personeli gelene kadar yapılan müdahaleye ‘ilk yardım’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_23_img_0.png",
                  "firstLetter": "İ"
            },
            {
                  "id": "term_35",
                  "title": "İlk Yardım Kiti",
                  "category": "GENEL TERİMLER",
                  "definition": "İlk yardımda kullanılmak üzere içinde çeşitli sağlık malzemelerinin olduğu çantaya denir.",
                  "imageAsset": "assets/images/disaster_dict/page_23_img_1.png",
                  "firstLetter": "İ"
            },
            {
                  "id": "term_36",
                  "title": "İtfaiye",
                  "category": "GÜVENİLİR BİNALAR",
                  "definition": "Yangın çıktığında yangını söndürmeye gelen ekibe ve binasına itfaiye denir.",
                  "imageAsset": "assets/images/disaster_dict/page_38_img_0.png",
                  "firstLetter": "İ"
            },
            {
                  "id": "term_37",
                  "title": "İtfaiyeci",
                  "category": "GÜVENİLİR PERSONEL",
                  "definition": "Yangın çıktığında söndüren ve üzerinde ‘itfaiye’ yazan üniforma giyen insanlara itfaiyeci denir.",
                  "imageAsset": "assets/images/disaster_dict/page_40_img_0.png",
                  "firstLetter": "İ"
            },
            {
                  "id": "term_38",
                  "title": "İtfaiye Aracı",
                  "category": "GÜVENİLİR ARAÇLAR",
                  "definition": "Yangın söndürmek ve itfaiyecileri taşımak için kullanılan kırmızı renkli özel sirenli taşıtlara itfaiye aracı denir.",
                  "imageAsset": "assets/images/disaster_dict/page_43_img_0.png",
                  "firstLetter": "İ"
            },
            {
                  "id": "term_39",
                  "title": "Kaya Düşmesi",
                  "category": "AFETLER",
                  "definition": "Dağlardaki kayaların aşağıya düşmesine ‘kaya düşmesi’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_9_img_0.png",
                  "firstLetter": "K"
            },
            {
                  "id": "term_40",
                  "title": "Kaybolma",
                  "category": "ACİL DURUMLAR",
                  "definition": "Nerede olduğunu bilmemeye ‘kaybolma’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_14_img_0.png",
                  "firstLetter": "K"
            },
            {
                  "id": "term_41",
                  "title": "Kızılay",
                  "category": "GENEL TERİMLER",
                  "definition": "Afet ve acil durumlardan etkilenen insanlara yardım eden bir kuruluştur.",
                  "imageAsset": "assets/images/disaster_dict/page_24_img_0.png",
                  "firstLetter": "K"
            },
            {
                  "id": "term_42",
                  "title": "Koş! Acele Et!",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Tehlikeli bir durum olduğunda bulunduğumuz ortam yada kişiden koşarak uzaklaşmalıyız.",
                  "imageAsset": "assets/images/disaster_dict/page_34_img_0.png",
                  "firstLetter": "K"
            },
            {
                  "id": "term_43",
                  "title": "Kurtarma",
                  "category": "GENEL TERİMLER",
                  "definition": "Tehlikedeki bir kişiyi güvenli bir yere götürmeye kurtarma denir.",
                  "imageAsset": "assets/images/disaster_dict/page_24_img_1.png",
                  "firstLetter": "K"
            },
            {
                  "id": "term_44",
                  "title": "Kurtarma Helikopteri",
                  "category": "GENEL TERİMLER",
                  "definition": "Acil durumlarda insanlara yardım etmek için kullanılan helikoptere denir.",
                  "imageAsset": "assets/images/disaster_dict/page_25_img_0.png",
                  "firstLetter": "K"
            },
            {
                  "id": "term_45",
                  "title": "Kurtarma Köpeği",
                  "category": "GÜVENİLİR PERSONEL",
                  "definition": "Enkaz altında insanları ya da eşyaları koklayarak bulmak için özel eğitilmiş köpeklere kurtarma köpeği denir.",
                  "imageAsset": "assets/images/disaster_dict/page_40_img_1.png",
                  "firstLetter": "K"
            },
            {
                  "id": "term_46",
                  "title": "Mesaj Göndermek",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Tehlikeli bir durumda güvendiğimiz bir tanıdığımıza telefondan mesaj atarak yardım istemeliyiz.",
                  "imageAsset": "assets/images/disaster_dict/page_34_img_1.png",
                  "firstLetter": "M"
            },
            {
                  "id": "term_47",
                  "title": "Orman Yangını",
                  "category": "AFETLER",
                  "definition": "Ormanları yakan büyük yangınlara ‘orman yangını’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_9_img_1.png",
                  "firstLetter": "O"
            },
            {
                  "id": "term_48",
                  "title": "Patlama",
                  "category": "ACİL DURUMLAR",
                  "definition": "Bir eşyanın aniden ve büyük bir gürültü ile parçalanarak etrafına zarar vermesine ‘patlama’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_14_img_1.png",
                  "firstLetter": "P"
            },
            {
                  "id": "term_49",
                  "title": "Polis",
                  "category": "GÜVENİLİR PERSONEL",
                  "definition": "İnsanları, arabalarını ve evlerini koruyan, üzerinde ‘polis’ yazan üniforma giyen güvenilir insanlara polis denir.",
                  "imageAsset": "assets/images/disaster_dict/page_41_img_0.png",
                  "firstLetter": "P"
            },
            {
                  "id": "term_50",
                  "title": "Polis Arabası",
                  "category": "GÜVENİLİR ARAÇLAR",
                  "definition": "Polislerin kullandığı, üzerinde ‘Polis’ yazan ve tepe lambası olan taşıtlara polis arabası denir.",
                  "imageAsset": "assets/images/disaster_dict/page_43_img_1.png",
                  "firstLetter": "P"
            },
            {
                  "id": "term_51",
                  "title": "Polis Merkezi",
                  "category": "GÜVENİLİR BİNALAR",
                  "definition": "Polislerin çalıştığı ve güvenliğimiz için başvurduğumuz binaya polis merkezi (karakol) denir.",
                  "imageAsset": "assets/images/disaster_dict/page_38_img_1.png",
                  "firstLetter": "P"
            },
            {
                  "id": "term_52",
                  "title": "Sağlık Ekibi",
                  "category": "GÜVENİLİR PERSONEL",
                  "definition": "Hasta ya da yaralı olduğumuzda bizi iyileştiren doktor, hemşire ve acil tıp teknisyenlerine sağlık ekibi denir.",
                  "imageAsset": "assets/images/disaster_dict/page_41_img_1.png",
                  "firstLetter": "S"
            },
            {
                  "id": "term_53",
                  "title": "Sana Yardım Edecek Birini Bulmak",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Tehlikeli bir durum olduğunda bize yardımcı olması için üniformalı birine gitmeliyiz.",
                  "imageAsset": "assets/images/disaster_dict/page_35_img_0.png",
                  "firstLetter": "S"
            },
            {
                  "id": "term_54",
                  "title": "Sel",
                  "category": "AFETLER",
                  "definition": "Çok fazla yağmur yağması sebebi ile her yerin sular altında kalmasına ‘sel’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_10_img_0.png",
                  "firstLetter": "S"
            },
            {
                  "id": "term_55",
                  "title": "Sığınak",
                  "category": "GENEL TERİMLER",
                  "definition": "Tehlike anlarında güvende olabileceğimiz yerlere ‘sığınak’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_25_img_1.png",
                  "firstLetter": "S"
            },
            {
                  "id": "term_56",
                  "title": "Siren",
                  "category": "UYARI İŞARETLERİ",
                  "definition": "Polis arabası, ambulans ve itfaiye aracında çevreyi uyarmak için kullanılan yüksek sesli uyarı nesnesidir.",
                  "imageAsset": "assets/images/disaster_dict/page_44_img_1.png",
                  "firstLetter": "S"
            },
            {
                  "id": "term_57",
                  "title": "Sis",
                  "category": "GENEL TERİMLER",
                  "definition": "Her yeri beyaz bulutla kaplayan ve önümüzü görmeyi zorlaştıran hava durumuna ‘sis’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_26_img_0.png",
                  "firstLetter": "S"
            },
            {
                  "id": "term_58",
                  "title": "Söndürmek",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Ateş sönene kadar yangın söndürücüyü alevlere sıkmaya söndürme denir.",
                  "imageAsset": "assets/images/disaster_dict/page_35_img_1.png",
                  "firstLetter": "S"
            },
            {
                  "id": "term_59",
                  "title": "Su Birikintisi",
                  "category": "GENEL TERİMLER",
                  "definition": "Yerde biriken kirli sulara ‘su birikintisi’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_26_img_1.png",
                  "firstLetter": "S"
            },
            {
                  "id": "term_60",
                  "title": "Şimşek Çakması",
                  "category": "AFETLER",
                  "definition": "Bulutlardan çıkan ışığa ‘şimşek çakması’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_10_img_1.png",
                  "firstLetter": "Ş"
            },
            {
                  "id": "term_61",
                  "title": "Tahliye",
                  "category": "GENEL TERİMLER",
                  "definition": "İnsanları tehlikeli bir yerden güvenli bir yere götürmeye ‘tahliye’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_27_img_0.png",
                  "firstLetter": "T"
            },
            {
                  "id": "term_62",
                  "title": "Tatbikat",
                  "category": "GENEL TERİMLER",
                  "definition": "Tehlike durumlarında yapılacakları önceden uygulamaya ‘tatbikat’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_27_img_1.png",
                  "firstLetter": "T"
            },
            {
                  "id": "term_63",
                  "title": "Toplanma Alanı",
                  "category": "GENEL TERİMLER",
                  "definition": "Acil ve tehlikeli durumlarda gidilmesi gereken güvenli açık alanlara ‘toplanma alanı’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_28_img_0.png",
                  "firstLetter": "T"
            },
            {
                  "id": "term_64",
                  "title": "Toplanma Alanına Gitmek",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Tehlikeli bir durum olduğunda güvende olmak için toplanma alanına gitmeliyiz. Toplanma alanı işareti budur.",
                  "imageAsset": "assets/images/disaster_dict/page_36_img_0.png",
                  "firstLetter": "T"
            },
            {
                  "id": "term_65",
                  "title": "Tsunami",
                  "category": "AFETLER",
                  "definition": "Deprem sonrası denizde veya okyanuslarda oluşan ve binalara zarar veren dev dalgalara ‘tsunami’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_11_img_0.png",
                  "firstLetter": "T"
            },
            {
                  "id": "term_66",
                  "title": "Uyarı İşareti",
                  "category": "UYARI İŞARETLERİ",
                  "definition": "Bu işaret tehlikelere karşı dikkatli olmamız gerektiğini gösterir. Bu işareti gördüğümüzde çevremize daha fazla dikkat etmeliyiz.",
                  "imageAsset": "assets/images/disaster_dict/page_45_img_0.png",
                  "firstLetter": "U"
            },
            {
                  "id": "term_67",
                  "title": "Volkanik Patlama",
                  "category": "AFETLER",
                  "definition": "Yanardağın tepesinden aşağıya doğru akan alevlere volkanik patlama denir. Patlama sırasında kül ve duman da püskürür.",
                  "imageAsset": "assets/images/disaster_dict/page_11_img_1.png",
                  "firstLetter": "V"
            },
            {
                  "id": "term_68",
                  "title": "Yangın",
                  "category": "AFETLER",
                  "definition": "Bir yerin büyük alevlerle yanmasına ‘yangın’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_12_img_0.png",
                  "firstLetter": "Y"
            },
            {
                  "id": "term_69",
                  "title": "Yangın Alarmı",
                  "category": "UYARI İŞARETLERİ",
                  "definition": "Bulunduğumuz binada yangın çıktığında insanları uyarmak için basmamız gereken zile veya butona yangın alarmı denir.",
                  "imageAsset": "assets/images/disaster_dict/page_45_img_1.png",
                  "firstLetter": "Y"
            },
            {
                  "id": "term_70",
                  "title": "Yangın Merdiveni",
                  "category": "GENEL TERİMLER",
                  "definition": "Yangın veya acil bir durumda binadan çıkmak için kullanılan bina dışındaki merdivene denir.",
                  "imageAsset": "assets/images/disaster_dict/page_28_img_1.png",
                  "firstLetter": "Y"
            },
            {
                  "id": "term_71",
                  "title": "Yangın Söndürme Dolabı",
                  "category": "GENEL TERİMLER",
                  "definition": "İçinde yangın söndürme hortumu ve musluk bulunan dolaba denir.",
                  "imageAsset": "assets/images/disaster_dict/page_29_img_0.png",
                  "firstLetter": "Y"
            },
            {
                  "id": "term_72",
                  "title": "Yangın Söndürücü",
                  "category": "GENEL TERİMLER",
                  "definition": "Yangını söndürmek için kullanılan cihaza ‘yangın söndürücü’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_29_img_1.png",
                  "firstLetter": "Y"
            },
            {
                  "id": "term_73",
                  "title": "Yangın Tehlikesi",
                  "category": "UYARI İŞARETLERİ",
                  "definition": "Bu işaret yangın çıkma tehlikesi olduğunu gösterir. İşareti gördüğün yerde kesinlikle ateş yakmamalısın.",
                  "imageAsset": "assets/images/disaster_dict/page_46_img_0.png",
                  "firstLetter": "Y"
            },
            {
                  "id": "term_74",
                  "title": "Yaralı",
                  "category": "GENEL TERİMLER",
                  "definition": "Vücudunda kesik veya delik oluşan kişilere ‘yaralı’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_30_img_0.png",
                  "firstLetter": "Y"
            },
            {
                  "id": "term_75",
                  "title": "Yardım İstemek İçin Düdük Çalmak",
                  "category": "UYGUN EYLEMLER",
                  "definition": "Tehlike anında yardım istemek için düdükle yüksek bir ses çıkarabiliriz. Eğer enkaz altındaysak havanın geldiği yöne doğru dönerek üflemeliyiz.",
                  "imageAsset": "assets/images/disaster_dict/page_36_img_1.png",
                  "firstLetter": "Y"
            },
            {
                  "id": "term_76",
                  "title": "Yüksek Yer",
                  "category": "GENEL TERİMLER",
                  "definition": "Bulunduğun alandaki her şeyden daha yüksekte olan yerdir. Sel durumunda yüksek yerde güvende olunur.",
                  "imageAsset": "assets/images/disaster_dict/page_30_img_1.png",
                  "firstLetter": "Y"
            },
            {
                  "id": "term_77",
                  "title": "Zehirlenme",
                  "category": "ACİL DURUMLAR",
                  "definition": "Yediğimiz, içtiğimiz ya da kokladığımız bir şeyin bizi hasta etmesine ‘zehirlenme’ denir.",
                  "imageAsset": "assets/images/disaster_dict/page_15_img_0.png",
                  "firstLetter": "Z"
            }
      ],
      "budgetSettings": {
            "denominations": [
                  {
                        "id": "money_200",
                        "val": 200,
                        "name": "200 TL",
                        "sub": "Kağıt Banknot",
                        "isCoin": false,
                        "image": "assets/images/tl_200_note.jpg",
                        "color": "#9333EA"
                  },
                  {
                        "id": "money_100",
                        "val": 100,
                        "name": "100 TL",
                        "sub": "Kağıt Banknot",
                        "isCoin": false,
                        "image": "assets/images/tl_100_note.jpg",
                        "color": "#0284C7"
                  },
                  {
                        "id": "money_50",
                        "val": 50,
                        "name": "50 TL",
                        "sub": "Kağıt Banknot",
                        "isCoin": false,
                        "image": "assets/images/tl_50_note.jpg",
                        "color": "#EA580C"
                  },
                  {
                        "id": "money_20",
                        "val": 20,
                        "name": "20 TL",
                        "sub": "Kağıt Banknot",
                        "isCoin": false,
                        "image": "assets/images/tl_20_note.jpg",
                        "color": "#16A34A"
                  },
                  {
                        "id": "money_10",
                        "val": 10,
                        "name": "10 TL",
                        "sub": "Kağıt Banknot",
                        "isCoin": false,
                        "image": "assets/images/tl_10_note.jpg",
                        "color": "#DC2626"
                  },
                  {
                        "id": "money_5",
                        "val": 5,
                        "name": "5 TL",
                        "sub": "Kağıt Banknot",
                        "isCoin": false,
                        "image": "assets/images/tl_5_note.jpg",
                        "color": "#854D0E"
                  },
                  {
                        "id": "money_1",
                        "val": 1,
                        "name": "1 TL",
                        "sub": "Madeni Para",
                        "isCoin": true,
                        "image": "assets/images/tl_1_coin.jpg",
                        "color": "#D97706"
                  }
            ]
      },
      "sosAndContacts": {
            "childName": "",
            "emergencyPhone": "",
            "defaultHomeAddress": "",
            "defaultMedicalNotes": "",
            "sosWhatsappTemplate": "🆘 ACİL DURUM: Şu an kayboldum! Canlı Harita Konumum aşağıdadır. Olduğum yerde bekliyorum, lütfen beni buradan alın!",
            "contacts": []
      },
      "calendarModule": {
            "texts": {
                  "screenTitle": "Takvimim",
                  "tableSubtitle": "HAFTALIK PLAN TABLOSU",
                  "dailySubtitle": "GÜNLÜK DETAY PLANI",
                  "helperText": "Haftalık Tablo: Kutuya dokunarak görevleri görebilir veya ekleyebilirsin (Maks. 3)",
                  "col0Header": "HAFTANIN GÜNLERİ",
                  "col1Header": "1. ÖĞLE ÖNCESİ",
                  "col2Header": "2. ÖĞLE YEMEĞİ",
                  "col3Header": "3. ÖĞLE SONRASI",
                  "col4Header": "4. AKŞAM YEMEĞİ",
                  "col5Header": "5. AKŞAM SONRASI",
                  "slot0Title": "Öğle yemeğinden önce",
                  "slot1Title": "Öğle Yemeği 🍲",
                  "slot2Title": "Öğle yemeğinden sonra",
                  "slot3Title": "Akşam Yemeği 🥗",
                  "slot4Title": "Akşam yemeğinden sonra",
                  "lockedBadgeText": "KİLİTLİ",
                  "fixedCellText": "SABİT"
            },
            "weeklySchedule": {
                  "0": { "0": [], "2": [], "4": [] },
                  "1": { "0": [], "2": [], "4": [] },
                  "2": { "0": [], "2": [], "4": [] },
                  "3": { "0": [], "2": [], "4": [] },
                  "4": { "0": [], "2": [], "4": [] },
                  "5": { "0": [], "2": [], "4": [] },
                  "6": { "0": [], "2": [], "4": [] }
            }
      },
      "scheduleAndTimer": {
            "routines": [
                  {
                        "id": "okula_gidecegim",
                        "title": "Okula gideceğim",
                        "group": "EĞ",
                        "groupName": "Eğitim",
                        "emoji": "🎒",
                        "period": "Eğitim",
                        "time": "EĞ"
                  },
                  {
                        "id": "rehabilitasyona_gidecegim",
                        "title": "Rehabilitasyona gideceğim",
                        "group": "EĞ",
                        "groupName": "Eğitim",
                        "emoji": "🏥",
                        "period": "Eğitim",
                        "time": "EĞ"
                  },
                  {
                        "id": "ders_calisacagim",
                        "title": "Ders çalışacağım",
                        "group": "EĞ",
                        "groupName": "Eğitim",
                        "emoji": "📚",
                        "period": "Eğitim",
                        "time": "EĞ"
                  },
                  {
                        "id": "ise_gidecegim",
                        "title": "İşe gideceğim",
                        "group": "İŞ",
                        "groupName": "İş",
                        "emoji": "💼",
                        "period": "İş",
                        "time": "İŞ"
                  },
                  {
                        "id": "is_gorusmesine_gidecegim",
                        "title": "İş görüşmesine gideceğim",
                        "group": "İŞ",
                        "groupName": "İş",
                        "emoji": "🤝",
                        "period": "İş",
                        "time": "İŞ"
                  },
                  {
                        "id": "spora_gidecegim",
                        "title": "Spora gideceğim",
                        "group": "KG",
                        "groupName": "Kişisel Gelişim",
                        "emoji": "🏃",
                        "period": "Kişisel Gelişim",
                        "time": "KG"
                  },
                  {
                        "id": "dernege_gidecegim",
                        "title": "Derneğe gideceğim",
                        "group": "KG",
                        "groupName": "Kişisel Gelişim",
                        "emoji": "🏛️",
                        "period": "Kişisel Gelişim",
                        "time": "KG"
                  },
                  {
                        "id": "kursa_gidecegim",
                        "title": "Kursa gideceğim",
                        "group": "KG",
                        "groupName": "Kişisel Gelişim",
                        "emoji": "🎨",
                        "period": "Kişisel Gelişim",
                        "time": "KG"
                  },
                  {
                        "id": "doktora_discive_gidecegim",
                        "title": "Doktora/Dişçiye gideceğim",
                        "group": "SĞ",
                        "groupName": "Sağlık",
                        "emoji": "🩺",
                        "period": "Sağlık",
                        "time": "SĞ"
                  },
                  {
                        "id": "evde_vakit_gecirecegim",
                        "title": "Evde vakit geçireceğim",
                        "group": "EV",
                        "groupName": "Ev",
                        "emoji": "🏠",
                        "period": "Ev",
                        "time": "EV"
                  },
                  {
                        "id": "temizlik_yapacagim",
                        "title": "Temizlik yapacağım",
                        "group": "EV",
                        "groupName": "Ev",
                        "emoji": "🧹",
                        "period": "Ev",
                        "time": "EV"
                  },
                  {
                        "id": "yemek_yapacagim",
                        "title": "Yemek yapacağım",
                        "group": "EV",
                        "groupName": "Ev",
                        "emoji": "🍳",
                        "period": "Ev",
                        "time": "EV"
                  },
                  {
                        "id": "camasir_yikayacagim",
                        "title": "Çamaşır yıkayacağım",
                        "group": "EV",
                        "groupName": "Ev",
                        "emoji": "🧺",
                        "period": "Ev",
                        "time": "EV"
                  },
                  {
                        "id": "bulasik_yikayacagim",
                        "title": "Bulaşık yıkayacağım",
                        "group": "EV",
                        "groupName": "Ev",
                        "emoji": "🍽️",
                        "period": "Ev",
                        "time": "EV"
                  },
                  {
                        "id": "odami_evi_toplayacagim",
                        "title": "Odamı/evi toplayacağım",
                        "group": "EV",
                        "groupName": "Ev",
                        "emoji": "🛏️",
                        "period": "Ev",
                        "time": "EV"
                  },
                  {
                        "id": "copleri_atacagim",
                        "title": "Çöpleri atacağım",
                        "group": "EV",
                        "groupName": "Ev",
                        "emoji": "🗑️",
                        "period": "Ev",
                        "time": "EV"
                  },
                  {
                        "id": "banyo_yapacagim",
                        "title": "Banyo yapacağım",
                        "group": "EV",
                        "groupName": "Ev",
                        "emoji": "🚿",
                        "period": "Ev",
                        "time": "EV"
                  },
                  {
                        "id": "sinemaya_gidecegim",
                        "title": "Sinemaya gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "🎬",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "tiyatroya_gidecegim",
                        "title": "Tiyatroya gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "🎭",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "kafeye_gidecegim",
                        "title": "Kafeye gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "☕",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "konsere_gidecegim",
                        "title": "Konsere gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "🎵",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "muzeye_gidecegim",
                        "title": "Müzeye gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "🏛️",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "alisverise_gidecegim",
                        "title": "Alışverişe gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "🛍️",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "bowlinge_gidecegim",
                        "title": "Bowlinge gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "🎳",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "kuaföre_berbere_gidecegim",
                        "title": "Kuaföre/berbere gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "💇",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "piknige_gidecegim",
                        "title": "Pikniğe gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "🧺",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "maca_gidecegim",
                        "title": "Maça gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "⚽",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "parti_kutlamaya_gidecegim",
                        "title": "Parti ve kutlamaya gideceğim",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "🎉",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  },
                  {
                        "id": "misafir_agirlayacagim",
                        "title": "Misafir ağırlayacağım",
                        "group": "SZ",
                        "groupName": "Serbest Zaman",
                        "emoji": "🫖",
                        "period": "Serbest Zaman",
                        "time": "SZ"
                  }
            ],
            "freeTimeActivities": [
                  {
                        "id": "ft_q_1",
                        "title": "1. Nereye gideceğim?",
                        "duration": "Etkinliği yapacağın mekan veya yer",
                        "icon": "📍",
                        "category": "1. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_2",
                        "title": "2. Neden gideceğim?",
                        "duration": "Bu etkinliği yapma amacın",
                        "icon": "❓",
                        "category": "2. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_3",
                        "title": "3. Haftalık programımda serbest zamanlarım ne zaman?",
                        "duration": "Haftalık takvimindeki uygun boşluklar",
                        "icon": "🗓️",
                        "category": "3. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_4",
                        "title": "4. Ne zaman gideceğim? Hangi gün? Hangi saat?",
                        "duration": "Gidiş günün ve buluşma saatin",
                        "icon": "⏰",
                        "category": "4. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_5",
                        "title": "5. Kimlerle gideceğim? Kimleri davet edeceğim?",
                        "duration": "Yanında kim olacak, kimi çağıracaksın?",
                        "icon": "👫",
                        "category": "5. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_6",
                        "title": "6. Hazırlık olarak ne yapacağım? Bilet almak, rezervasyon yaptırmak, arkadaşlarını aramak gibi.",
                        "duration": "Gitmeden önce yapılması gereken hazırlıklar",
                        "icon": "📞",
                        "category": "6. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_7",
                        "title": "7. Nasıl gideceğim?",
                        "duration": "Kullanacağın ulaşım aracı",
                        "icon": "🚌",
                        "category": "7. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_8",
                        "title": "8. Ne kadar paraya ihtiyacım var?",
                        "duration": "Tahmini harcama bütçen",
                        "icon": "💵",
                        "category": "8. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_9",
                        "title": "9. Çantamda neler olmalı?",
                        "duration": "Yanına alman gereken eşyalar",
                        "icon": "🎒",
                        "category": "9. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_10",
                        "title": "10. Nasıl giyinmeliyim?",
                        "duration": "Hava durumuna ve mekana uygun kıyafet seçimi",
                        "icon": "👔",
                        "category": "10. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_11",
                        "title": "11. Gittiğim yerde nasıl davranmalıyım?",
                        "duration": "Toplumsal kurallar ve nezaket",
                        "icon": "👥",
                        "category": "11. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_12",
                        "title": "12. Eve nasıl döneceğim?",
                        "duration": "Dönüş planın ve zamanın",
                        "icon": "🏠",
                        "category": "12. Planlama Adımı"
                  },
                  {
                        "id": "ft_q_13",
                        "title": "13. Kim yardım edebilir?",
                        "duration": "Bir sorun çıkarsa veya kaybolursan destek alacağın kişiler",
                        "icon": "🤝",
                        "category": "13. Planlama Adımı"
                  }
            ],
            "timerPresets": [
                  {
                        "id": "tm_1",
                        "label": "5 Dakika Görsel Sayaç",
                        "minutes": 5,
                        "icon": "⏱️"
                  },
                  {
                        "id": "tm_2",
                        "label": "10 Dakika Görsel Sayaç",
                        "minutes": 10,
                        "icon": "⏱️"
                  },
                  {
                        "id": "tm_3",
                        "label": "15 Dakika Görsel Sayaç",
                        "minutes": 15,
                        "icon": "⏱️"
                  },
                  {
                        "id": "tm_4",
                        "label": "30 Dakika Görsel Sayaç",
                        "minutes": 30,
                        "icon": "⏱️"
                  },
                  {
                        "id": "tm_5",
                        "label": "45 Dakika Görsel Sayaç",
                        "minutes": 45,
                        "icon": "⏱️"
                  },
                  {
                        "id": "tm_6",
                        "label": "60 Dakika Görsel Sayaç",
                        "minutes": 60,
                        "icon": "⏱️"
                  }
            ]
      },
      "surveyQuestions": {
            "isyeri": [
                  {
                        "id": "is_tarih",
                        "text": "Tarihi Seç:",
                        "inputType": "date",
                        "type": "Tarih Seçimi",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_yer_adi",
                        "text": "Çalıştığım yerin adı nedir?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Örn: ABC Market, Ofis, Kafe..."
                  },
                  {
                        "id": "is_mesai_saatleri",
                        "text": "Mesai saatlerim nasıldı?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [
                              "08:00 - 17:00",
                              "08:30 - 17:30",
                              "09:00 - 18:00",
                              "Vardiyalı"
                        ],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Mesai başlangıç ve bitiş saatlerini belirt..."
                  },
                  {
                        "id": "is_gelis_saati",
                        "text": "Bugün işe saat kaçta geldim?",
                        "inputType": "time",
                        "type": "Saat Seçimi",
                        "options": [],
                        "quickSuggestions": [
                              "08:00",
                              "08:15",
                              "08:30",
                              "08:45",
                              "09:00"
                        ],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_vaktinde_geldim_mi",
                        "text": "Bugün işe vaktinde geldim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_mesaiye_uydum_mu",
                        "text": "Bugün mesai saatlerime uydum mu?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_tamamlanan_isler",
                        "text": "Bugün hangi işleri tamamladım?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [
                              "Masa Düzenleme",
                              "Dosyalama",
                              "Temizlik",
                              "Koli Taşıma",
                              "Müşteri Karşılama",
                              "Veri Girişi"
                        ],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Tamamladığın işleri yaz veya mikrofonla anlat..."
                  },
                  {
                        "id": "is_her_seyi_yaptim_mi",
                        "text": "Bugün işte yapmam gereken her şeyi yaptım mı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_yapilan_is_nasildi",
                        "text": "Bugün yaptığım iş nasıldı? (Birden fazla seçebilirsiniz)",
                        "inputType": "multiChoice",
                        "type": "Çoklu Seçim",
                        "options": [
                              "Kolaydı",
                              "Zordu",
                              "Eğlenceliydi",
                              "İlginçti",
                              "Yorucuydu",
                              "Sıkıcıydı",
                              "Diğer"
                        ],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_zorluk_cektim_mi",
                        "text": "Bugün işimi yaparken zorluk çektim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "Zorlandığınız işleri yazınız veya sesli söyleyiniz:",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_zorluk_cozum",
                        "text": "Bugün işimde karşılaştığım zorlukları nasıl çözdüm?",
                        "inputType": "singleChoice",
                        "type": "Tekli Seçim",
                        "options": [
                              "Karşılaştığım zorluğu çözemedim",
                              "Kendi başıma çözdüm.",
                              "İş arkadaşımın yardımıyla çözdüm.",
                              "Müdürümün yardımıyla çözdüm.",
                              "İş koçumun yardımıyla çözdüm.",
                              "Ailemin yardımıyla çözdüm."
                        ],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "is_zorluk_cektim_mi",
                        "hint": ""
                  },
                  {
                        "id": "is_kiminle_calistim",
                        "text": "Bugün kiminle çalıştım? (İsim yazabilir veya söyleyebilirsin)",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Birlikte çalıştığın çalışma arkadaşlarının isimleri..."
                  },
                  {
                        "id": "is_arkadas_yardim_istedi_mi",
                        "text": "Bugün herhangi bir iş arkadaşım benden yardım istedi mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "Arkadaşın senden ne istedi yazınız:",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_arkadas_gorev_verdi_mi",
                        "text": "Bugün iş arkadaşlarından biri sana bir görev verdi mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "Hangi görev verildiğini yazınız:",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_gorevi_yerine_getirdim_mi",
                        "text": "Bugün iş arkadaşımın benden istediği görevi yerine getirdim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "is_arkadas_gorev_verdi_mi",
                        "hint": ""
                  },
                  {
                        "id": "is_elestiri_aldim_mi",
                        "text": "Bugün eleştiri aldım mı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_sinirlendim_mi",
                        "text": "Bugün iş yerinde hiç sinirlendim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_yoruldum_mu",
                        "text": "Bugün iş yerinde yoruldum mu?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_stres_oldum_mu",
                        "text": "Bugün iş yerinde stres oldum mu?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_memnun_kaldim_mi",
                        "text": "Bugün iş yerimde geçirdiğim günden memnun kaldım mı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "is_en_cok_neyi_sevdim",
                        "text": "Bugün işimle ilgili en çok neyi sevdim?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Seni en çok mutlu eden şeyi yaz..."
                  },
                  {
                        "id": "is_neyi_sevmedim",
                        "text": "Bugün iş yerimdeki neyi sevmedim?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Hoşuna gitmeyen veya rahatsız olduğun bir an..."
                  },
                  {
                        "id": "is_ne_yapilsa_daha_iyi",
                        "text": "İş yerimde ne yapılsa daha iyi çalışabilirim?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Sana yardımcı olacak önerilerin..."
                  },
                  {
                        "id": "is_duygu_durumu",
                        "text": "Bugün iş gününün sonunda kendini nasıl hissediyorsun?",
                        "inputType": "singleChoice",
                        "type": "Tekli Seçim",
                        "options": [
                              "Mutlu 😊",
                              "Normal 🙂",
                              "Heyecanlı 🤩",
                              "Yorgun 😴",
                              "Stresli 😟",
                              "Üzgün 😢",
                              "Kızgın 😠"
                        ],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  }
            ],
            "okul": [
                  {
                        "id": "okul_tarih",
                        "text": "Tarihi Seç:",
                        "inputType": "date",
                        "type": "Tarih Seçimi",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_vaktinde_gittim_mi",
                        "text": "Bugün okula vaktinde gittim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_derslere_saatinde_girdim_mi",
                        "text": "Bugün derslere saatinde girdim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_hangi_dersler_vardi",
                        "text": "Bugün hangi derslerim vardı?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [
                              "Türkçe",
                              "Matematik",
                              "Resim",
                              "Beden Eğitimi",
                              "Müzik",
                              "Fen Bilimleri",
                              "Sosyal Bilgiler"
                        ],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Derslerini yaz veya sesli söyle..."
                  },
                  {
                        "id": "okul_tum_derslere_girdim_mi",
                        "text": "Bugün tüm derslere girdim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_dersler_nasildi",
                        "text": "Bugün derslerim nasıldı? (Tek tek veya birden fazla seçebilirsin)",
                        "inputType": "multiChoice",
                        "type": "Çoklu Seçim",
                        "options": [
                              "Kolaydı",
                              "Zordu",
                              "Eğlenceliydi",
                              "İlginçti",
                              "Yorucuydu",
                              "Sıkıcıydı",
                              "Diğer"
                        ],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_zorluk_cektim_mi",
                        "text": "Bugün derslerde zorluk çektim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "Zorlandığınız dersleri yazınız veya sesli söyleyiniz:",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_zorluk_cozum",
                        "text": "Bugün okulda karşılaştığım zorlukları nasıl çözdüm?",
                        "inputType": "singleChoice",
                        "type": "Tekli Seçim",
                        "options": [
                              "Karşılaştığım zorluğu çözemedim",
                              "Kendi başıma çözdüm.",
                              "Sınıf arkadaşlarımın yardımıyla çözdüm.",
                              "Okul Müdürümün yardımıyla çözdüm.",
                              "Öğretmenimin yardımıyla çözdüm.",
                              "Ailemin yardımıyla çözdüm."
                        ],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "okul_zorluk_cektim_mi",
                        "hint": ""
                  },
                  {
                        "id": "okul_arkadas_yardim_istedi_mi",
                        "text": "Bugün bir okul arkadaşım benden yardım istedi mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "Arkadaşının ne yardım istediğini yazınız:",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_ogretmen_gorev_verdi_mi",
                        "text": "Bugün öğretmenlerimden biri bana bir görev verdi mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "Hangi görev verildiğini yazınız:",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_gorevi_yerine_getirdim_mi",
                        "text": "Bugün öğretmenimin benden istediği görevi yerine getirdim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "okul_ogretmen_gorev_verdi_mi",
                        "hint": ""
                  },
                  {
                        "id": "okul_elestiri_aldim_mi",
                        "text": "Bugün eleştiri aldım mı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_sinirlendim_mi",
                        "text": "Bugün okulda hiç sinirlendim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_yoruldum_mu",
                        "text": "Bugün okulda yoruldum mu?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_stres_oldum_mu",
                        "text": "Bugün okulda stres oldum mu?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_memnun_kaldim_mi",
                        "text": "Bugün okulda geçirdiğim vakitten memnun kaldım mı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "okul_arkadaslarim",
                        "text": "Bugün okulda hangi arkadaşlarımla vakit geçirdim?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Görüştüğün arkadaşlarının isimleri..."
                  },
                  {
                        "id": "okul_en_cok_neyi_sevdim",
                        "text": "Bugün okulumla ilgili en çok neyi sevdim?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Okuldaki en güzel anın..."
                  },
                  {
                        "id": "okul_neyi_sevmedim",
                        "text": "Bugün okulumdaki neyi sevmedim?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Seni üzen veya canını sıkan bir şey..."
                  },
                  {
                        "id": "okul_ogretmen_onerisi",
                        "text": "Öğretmenim ne yaparsa dersleri daha iyi anlarım?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Öğretmenine önerin veya fikirlerin..."
                  },
                  {
                        "id": "okul_duygu_durumu",
                        "text": "Bugün okul gününün sonunda kendini nasıl hissediyorsun?",
                        "inputType": "singleChoice",
                        "type": "Tekli Seçim",
                        "options": [
                              "Mutlu 😊",
                              "Normal 🙂",
                              "Heyecanlı 🤩",
                              "Yorgun 😴",
                              "Stresli 😟",
                              "Üzgün 😢",
                              "Kızgın 😠"
                        ],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  }
            ],
            "tumGun": [
                  {
                        "id": "gun_tarih",
                        "text": "Tarihi Seç:",
                        "inputType": "date",
                        "type": "Tarih Seçimi",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_kacta_uyandim",
                        "text": "Bugün kaçta uyandım?",
                        "inputType": "time",
                        "type": "Saat Seçimi",
                        "options": [],
                        "quickSuggestions": [
                              "07:00",
                              "07:30",
                              "08:00",
                              "08:30",
                              "09:00",
                              "09:30"
                        ],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_neler_yaptim",
                        "text": "Bugün neler yaptım? (Sesli yazdırma yapabilirsin)",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Gün içindeki önemli aktivitelerini anlat..."
                  },
                  {
                        "id": "gun_her_seyi_yaptim_mi",
                        "text": "Bugün yapmam gereken her şeyi yaptım mı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_nasil_gecti",
                        "text": "Bugün nasıldı? (Birden fazla seçebilirsiniz)",
                        "inputType": "multiChoice",
                        "type": "Çoklu Seçim",
                        "options": [
                              "Kolaydı",
                              "Zordu",
                              "Eğlenceliydi",
                              "İlginçti",
                              "Yorucuydu",
                              "Sıkıcıydı",
                              "Diğer"
                        ],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_zorlandigim_sey",
                        "text": "Bugün yapmakta zorlandığın bir şey oldu mu?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "Zorlandığın şeyleri yazınız veya sesli söyleyiniz:",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_zorluk_cozum",
                        "text": "Bugün karşılaştığım zorlukları nasıl çözdüm?",
                        "inputType": "singleChoice",
                        "type": "Tekli Seçim",
                        "options": [
                              "Karşılaştığım zorluğu çözemedim",
                              "Kendi başıma çözdüm.",
                              "Bir arkadaşımın yardımıyla çözdüm.",
                              "Müdürümün yardımıyla çözdüm.",
                              "İş koçumun yardımıyla çözdüm.",
                              "Ailemin yardımıyla çözdüm."
                        ],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "gun_zorlandigim_sey",
                        "hint": ""
                  },
                  {
                        "id": "gun_kiminle_vakit_gecirdim",
                        "text": "Bugün kiminle vakit geçirdim? (İsim yazabilir veya söyleyebilirsin)",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Birlikte olduğun kişilerin isimleri..."
                  },
                  {
                        "id": "gun_yardim_istendi_mi",
                        "text": "Bugün biri benden yardım istedi mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "Ne istediğini yazınız:",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_evde_gorev_var_miydi",
                        "text": "Bugün evde bir görevim var mıydı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "Hangi görev olduğunu yazınız:",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_ev_gorevini_yaptim_mi",
                        "text": "Bugün evdeki görevimi yaptım mı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "gun_evde_gorev_var_miydi",
                        "hint": ""
                  },
                  {
                        "id": "gun_elestiri_aldim_mi",
                        "text": "Bugün eleştiri aldım mı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_sinirlendim_mi",
                        "text": "Bugün hiç sinirlendim mi?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_yoruldum_mu",
                        "text": "Bugün yoruldum mu?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_stres_oldum_mu",
                        "text": "Bugün stres oldum mu?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_memnun_kaldim_mi",
                        "text": "Bugün geçirdiğim günden memnun kaldım mı?",
                        "inputType": "yesNo",
                        "type": "Evet / Hayır",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  },
                  {
                        "id": "gun_en_cok_neyi_sevdim",
                        "text": "Bugünle ilgili en çok neyi sevdim?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Günün en parlak anını paylaş..."
                  },
                  {
                        "id": "gun_neyi_sevmedim",
                        "text": "Bugünle ilgili neyi sevmedim?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Hoşuna gitmeyen bir detayı yaz..."
                  },
                  {
                        "id": "gun_yarin_ne_daha_iyi",
                        "text": "Yarın neyi daha iyi yapmak istiyorum?",
                        "inputType": "textVoice",
                        "type": "Metin / Sesli Yanıt",
                        "options": [],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": "Yarın için hedefin veya dileğin..."
                  },
                  {
                        "id": "gun_duygu_durumu",
                        "text": "Bugün kendini genel olarak nasıl hissediyorsun?",
                        "inputType": "singleChoice",
                        "type": "Tekli Seçim",
                        "options": [
                              "Mutlu 😊",
                              "Normal 🙂",
                              "Heyecanlı 🤩",
                              "Yorgun 😴",
                              "Stresli 😟",
                              "Üzgün 😢",
                              "Kızgın 😠"
                        ],
                        "quickSuggestions": [],
                        "followUpIfYes": "",
                        "dependsOnYesOf": "",
                        "hint": ""
                  }
            ]
      }
};
  }

  _loadLocalAppModules() {
    try {
      const raw = localStorage.getItem('ozel_app_modules_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        this.appModules = Object.assign(this._getDefaultAppModules(), parsed);
      }
    } catch (e) {
      console.warn('Local appModules load warning:', e);
    }
  }

  getAppModules() {
    return this.appModules;
  }

  async saveAppModuleSection(sectionKey, sectionData) {
    this.appModules[sectionKey] = sectionData;
    try {
      localStorage.setItem('ozel_app_modules_v2', JSON.stringify(this.appModules));
    } catch (e) {
      console.warn('localStorage quota warning:', e);
    }

    const jsonStr = JSON.stringify(sectionData);
    const updatedIso = new Date().toISOString();

    // 1. Firebase Firestore SDK ile kaydet
    if (this.db) {
      try {
        await this.db.collection('app_modules').doc(sectionKey).set({
          section: sectionKey,
          jsonData: jsonStr,
          updatedAt: updatedIso
        }, { merge: true });
      } catch (e) {
        console.warn('Firestore saveAppModuleSection warning:', e);
      }
    }

    // 2. Doğrudan Firestore REST API ile kaydet (%100 bulut garantisi)
    try {
      fetch(`https://firestore.googleapis.com/v1/projects/ozel-app-4ee23/databases/(default)/documents/app_modules/${encodeURIComponent(sectionKey)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            section: { stringValue: sectionKey },
            jsonData: { stringValue: jsonStr },
            updatedAt: { stringValue: updatedIso }
          }
        })
      }).catch(() => {});
    } catch (_) {}

    // 3. Yerel Sunucuya (/api/app-modules) kaydet
    fetch(`${this.apiBase}/api/app-modules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ section: sectionKey, data: sectionData }),
    }).catch(() => {});

    return this.appModules[sectionKey];
  }

  // 1. Google Firebase Firestore Canlı Bulut Bağlantısı
  _initFirebase() {
    try {
      if (typeof firebase !== 'undefined') {
        if (!firebase.apps || !firebase.apps.length) {
          firebase.initializeApp(firebaseConfig);
        }
        this.db = firebase.firestore();
        console.log('🔥 Firebase Firestore Bağlandı (ozel-app-4ee23)');
        this._updateConnectionIndicator(true, 'Firebase Bulut (ozel-app-4ee23)');

        // CANLI ÖĞRENCİ DİNLEYİCİSİ (Realtime Snapshot)
        this.db.collection('students').onSnapshot((snapshot) => {
          const list = [];
          snapshot.forEach((doc) => {
            const data = doc.data();
            data.id = doc.id;
            list.push(data);
          });
          this.students = list;
          if (typeof renderCurrentView === 'function') renderCurrentView();
        }, (err) => console.warn('Firestore students stream:', err));

        // CANLI ANKETLER / DEĞERLENDİRME FORMLARI DİNLEYİCİSİ
        this.db.collection('evaluations').onSnapshot((snapshot) => {
          const list = [];
          snapshot.forEach((doc) => {
            const data = doc.data();
            data.id = doc.id;
            list.push(data);
          });
          list.sort((a, b) => (b.id || '').localeCompare(a.id || ''));
          this.forms = list;
          if (typeof renderCurrentView === 'function') renderCurrentView();
        }, (err) => console.warn('Firestore evaluations stream:', err));

        // CANLI TARİFLER DİNLEYİCİSİ
        this.db.collection('recipes').onSnapshot((snapshot) => {
          if (!snapshot.empty) {
            const list = [];
            snapshot.forEach((doc) => {
              const data = doc.data();
              data.id = doc.id;
              list.push(this._normalizeRecipe(data));
            });
            list.sort((a, b) => (a.number || 0) - (b.number || 0));
            this.recipes = list;
            if (typeof renderCurrentView === 'function') renderCurrentView();
          }
        }, (err) => console.warn('Firestore recipes stream:', err));

        // CANLI GÖREVLER DİNLEYİCİSİ (Realtime Tasks Snapshot)
        this.db.collection('tasks').onSnapshot((snapshot) => {
          const list = [];
          snapshot.forEach((doc) => {
            const data = doc.data();
            data.id = doc.id;
            list.push(data);
          });
          list.sort((a, b) => (b.id || '').localeCompare(a.id || ''));
          this.tasks = list;
          if (typeof renderCurrentView === 'function') renderCurrentView();
        }, (err) => console.warn('Firestore tasks stream:', err));

        // CANLI ÖĞRETMENLER DİNLEYİCİSİ (Realtime Teachers Snapshot)
        this.db.collection('teachers').onSnapshot((snapshot) => {
          const list = [];
          snapshot.forEach((doc) => {
            const data = doc.data();
            data.id = doc.id;
            list.push(data);
          });
          if (list.length > 0 || snapshot.metadata.hasPendingWrites === false) {
            this.teachers = list;
            if (this.teachers.length > 0 && !this.activeTeacherId) {
              this.activeTeacherId = this.teachers[0].id;
            }
            if (typeof setupTeacherSelector === 'function') setupTeacherSelector();
            if (typeof renderCurrentView === 'function') renderCurrentView();
          }
        }, (err) => console.warn('Firestore teachers stream:', err));

        // CANLI UYGULAMA MODÜLLERİ DİNLEYİCİSİ (Oyunlar, Sosyal Öyküler, Afet Videoları/Sözlük, Bütçe, SOS, Takvim, Anket Soruları)
        this.db.collection('app_modules').onSnapshot((snapshot) => {
          snapshot.forEach((doc) => {
            const payload = doc.data();
            const key = (payload && payload.section) ? payload.section : doc.id;
            if (payload && payload.jsonData) {
              try {
                this.appModules[key] = JSON.parse(payload.jsonData);
              } catch (_) {}
            } else if (payload && payload.data !== undefined) {
              this.appModules[key] = payload.data;
            }
          });
          try {
            localStorage.setItem('ozel_app_modules_v2', JSON.stringify(this.appModules));
          } catch (_) {}
          if (typeof renderCurrentView === 'function') renderCurrentView();
        }, (err) => console.warn('Firestore app_modules stream:', err));
      }
    } catch (e) {
      console.warn('Firebase init fallback:', e);
    }
  }

  // 2. Canlı SSE (Server-Sent Events) Akışı (Yerel Sunucu Yedek Hattı)
  _initLiveStream() {
    if (typeof EventSource === 'undefined') return;

    try {
      this.eventSource = new EventSource(`${this.apiBase}/api/stream`);

      this.eventSource.addEventListener('connected', (e) => {
        if (!this.db) {
          this.isLiveConnected = true;
          const data = JSON.parse(e.data);
          console.log('⚡ Canlı Senkronizasyon Bağlandı. Ağ IP:', data.ip);
          this._updateConnectionIndicator(true, data.ip);
        }
      });

      // Yeni Öğrenci Eklendiğinde / Güncellendiğinde
      this.eventSource.addEventListener('student_added', (e) => {
        const newStudent = JSON.parse(e.data).data;
        const idx = this.students.findIndex((s) => s.id === newStudent.id || (s.name && s.name.trim().toLowerCase() === (newStudent.name || '').trim().toLowerCase()));
        if (idx >= 0) {
          this.students[idx] = Object.assign(this.students[idx], newStudent);
        } else {
          this.students.unshift(newStudent);
        }
        if (typeof showToast === 'function') {
          showToast('👤 Öğrenci Senkronize Edildi', `${newStudent.name} panele başarıyla yansıdı.`);
        }
        if (typeof renderCurrentView === 'function') renderCurrentView();
      });

      // Öğrenci Silindiğinde
      this.eventSource.addEventListener('student_deleted', (e) => {
        const payload = JSON.parse(e.data).data;
        this.students = this.students.filter((s) => s.id !== payload.id);
        if (typeof renderCurrentView === 'function') renderCurrentView();
      });

      // Yeni Değerlendirme Anketi Geldiğinde
      this.eventSource.addEventListener('new_evaluation', (e) => {
        const newEval = JSON.parse(e.data).data;
        if (!this.forms.some((f) => f.id === newEval.id)) {
          this.forms.unshift(newEval);
          if (typeof showToast === 'function') {
            showToast('📋 Yeni Anket Geldi!', `${newEval.studentName} "${newEval.formTitle}" formunu gönderdi.`);
          }
          if (typeof renderCurrentView === 'function') renderCurrentView();
        }
      });

      // Değerlendirme Anketi Silindiğinde
      this.eventSource.addEventListener('evaluation_deleted', (e) => {
        const payload = JSON.parse(e.data).data;
        if (payload && payload.all) {
          this.forms = [];
        } else if (payload && payload.id) {
          this.forms = this.forms.filter((f) => f.id !== payload.id);
        }
        if (typeof renderCurrentView === 'function') renderCurrentView();
      });

      // Görev Eklendiğinde veya Güncellendiğinde
      this.eventSource.addEventListener('task_added', (e) => {
        const newTask = JSON.parse(e.data).data;
        if (!this.tasks.some((t) => t.id === newTask.id)) {
          this.tasks.unshift(newTask);
          if (typeof renderCurrentView === 'function') renderCurrentView();
        }
      });

      this.eventSource.addEventListener('task_updated', (e) => {
        const updated = JSON.parse(e.data).data;
        if (updated && updated.id) {
          const idx = this.tasks.findIndex((t) => t.id === updated.id);
          if (idx >= 0) {
            this.tasks[idx].isCompleted = updated.isCompleted;
            if (typeof renderCurrentView === 'function') renderCurrentView();
          }
        }
      });

      this.eventSource.addEventListener('task_deleted', (e) => {
        const payload = JSON.parse(e.data).data;
        this.tasks = this.tasks.filter((t) => t.id !== payload.id);
        if (typeof renderCurrentView === 'function') renderCurrentView();
      });

      this.eventSource.addEventListener('database_reset', () => {
        this.students = [];
        this.teachers = [];
        this.forms = [];
        this.tasks = [];
        if (typeof renderCurrentView === 'function') renderCurrentView();
      });

      this.eventSource.onerror = () => {
        if (!this.db) {
          this.isLiveConnected = false;
          this._updateConnectionIndicator(false);
        }
      };
    } catch (err) {
      console.warn('Live stream init error:', err);
    }
  }

  _updateConnectionIndicator(isLive, ip) {
    const dot = document.querySelector('.status-dot');
    const label = document.querySelector('.cloud-status span');
    if (dot && label) {
      if (isLive) {
        dot.style.backgroundColor = '#10b981';
        dot.style.boxShadow = '0 0 10px #10b981';
        label.textContent = `Canlı Bağlantı Aktif (${ip || 'Bulut'})`;
      } else {
        dot.style.backgroundColor = '#f59e0b';
        dot.style.boxShadow = 'none';
        label.textContent = 'Çevrimdışı / Yerel Mod';
      }
    }
  }

  // 3. Tüm Verileri API'den veya Önbellekten Çek
  async loadAllFromApi() {
    try {
      const [resStd, resTch, resEval, resRec, resTsk, resMod] = await Promise.all([
        fetch(`${this.apiBase}/api/students`).then((r) => r.json()).catch(() => []),
        fetch(`${this.apiBase}/api/teachers`).then((r) => r.json()).catch(() => []),
        fetch(`${this.apiBase}/api/evaluations`).then((r) => r.json()).catch(() => []),
        fetch(`${this.apiBase}/api/recipes`).then((r) => r.json()).catch(() => []),
        fetch(`${this.apiBase}/api/tasks`).then((r) => r.json()).catch(() => []),
        fetch(`${this.apiBase}/api/app-modules`).then((r) => r.json()).catch(() => ({})),
      ]);

      if (resMod && typeof resMod === 'object' && Object.keys(resMod).length > 0) {
        this.appModules = Object.assign(this.appModules, resMod);
      }

      if (this.students.length === 0 && Array.isArray(resStd) && resStd.length > 0) {
        this.students = resStd;
      }
      this.teachers = Array.isArray(resTch) ? resTch : [];
      if (this.forms.length === 0 && Array.isArray(resEval) && resEval.length > 0) {
        this.forms = resEval;
      }
      if (this.recipes.length === 0 && Array.isArray(resRec) && resRec.length > 0) {
        this.recipes = resRec.map((r) => this._normalizeRecipe(r));
      }
      this.tasks = Array.isArray(resTsk) ? resTsk : [];

      if (this.teachers.length > 0 && !this.activeTeacherId) {
        this.activeTeacherId = this.teachers[0].id;
      }

      if (typeof setupTeacherSelector === 'function') setupTeacherSelector();
      if (typeof renderCurrentView === 'function') renderCurrentView();
    } catch (err) {
      console.warn('API fetch fallback to cache:', err);
    }
  }

  // Rol Yönetimi
  getCurrentRole() {
    return this.activeRole;
  }

  setCurrentRole(role) {
    this.activeRole = role;
  }

  getActiveTeacherId() {
    return this.activeTeacherId;
  }

  setActiveTeacherId(id) {
    this.activeTeacherId = id;
  }

  // Öğretmenler
  getTeachers() {
    return this.teachers;
  }

  getTeacherById(id) {
    return this.teachers.find((t) => t.id === id);
  }

  async addTeacher(teacher) {
    teacher.id = 'tch_' + Date.now();
    teacher.avatar = teacher.avatar || '👨‍🏫';
    teacher.assignedStudentIds = teacher.assignedStudentIds || [];
    this.teachers.push(teacher);

    if (this.db) {
      try {
        await this.db.collection('teachers').doc(teacher.id).set(teacher, { merge: true });
      } catch (e) {
        console.warn('Firestore addTeacher error:', e);
      }
    }

    fetch(`${this.apiBase}/api/teachers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(teacher),
    }).catch(console.error);

    return teacher;
  }

  async deleteTeacher(id) {
    this.teachers = this.teachers.filter((t) => t.id !== id);
    if (this.db) {
      try {
        await this.db.collection('teachers').doc(id).delete();
      } catch (e) {
        console.warn('Firestore deleteTeacher error:', e);
      }
    }
    fetch(`${this.apiBase}/api/teachers/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }).catch(console.error);
  }

  // Öğrenciler
  getStudents() {
    return this.students;
  }

  getStudentById(id) {
    return this.students.find((s) => s.id === id);
  }

  getStudentsForTeacher(teacherId) {
    if (!teacherId || this.teachers.length === 0) return this.students;
    return this.students.filter((s) => !s.teacherId || s.teacherId === teacherId);
  }

  async addStudent(student) {
    student.id = student.id || ('std_' + Date.now());
    student.avatar = student.avatar || '🧒';
    student.streakDays = student.streakDays || 0;

    // Firebase Firestore'a anında kaydet
    if (this.db) {
      try {
        await this.db.collection('students').doc(student.id).set(student, { merge: true });
      } catch (e) {
        console.warn('Firestore addStudent error:', e);
      }
    }

    // Yerel API'ye de kaydet
    fetch(`${this.apiBase}/api/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(student),
    }).catch(console.error);

    return student;
  }

  async deleteStudent(id) {
    this.students = this.students.filter((s) => s.id !== id);
    if (typeof renderCurrentView === 'function') renderCurrentView();

    // 1. Firebase Firestore SDK üzerinden sil
    if (this.db) {
      try {
        await this.db.collection('students').doc(id).delete();
      } catch (e) {
        console.warn('Firestore SDK delete error:', e);
      }
    }

    // 2. Doğrudan Firestore REST API üzerinden sil (Tarayıcı eklentisi / WebSocket engeline karşı %100 garanti)
    try {
      const encodedId = encodeURIComponent(id);
      await fetch(
        `https://firestore.googleapis.com/v1/projects/ozel-app-4ee23/databases/(default)/documents/students/${encodedId}`,
        { method: 'DELETE' }
      );
    } catch (e) {
      console.warn('Firestore REST delete error:', e);
    }

    // 3. Yerel sunucudan sil
    try {
      await fetch(`${this.apiBase}/api/students/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
    } catch (e) {
      console.warn('Student deletion server error:', e);
    }
  }

  // Formlar
  getForms() {
    return this.forms;
  }

  getFormById(id) {
    return this.forms.find((f) => f.id === id);
  }

  getFormsForTeacher(teacherId) {
    if (!teacherId || this.teachers.length === 0) return this.forms;
    const myStudents = this.getStudentsForTeacher(teacherId).map((s) => s.id);
    return this.forms.filter((f) => !f.studentId || myStudents.includes(f.studentId));
  }

  async saveReview(formId, teacherNote) {
    const form = this.forms.find((f) => f.id === formId);
    if (form) {
      form.status = 'reviewed';
      form.teacherNote = teacherNote;
    }

    if (this.db) {
      try {
        await this.db.collection('evaluations').doc(formId).update({
          status: 'reviewed',
          teacherNote: teacherNote
        });
      } catch (e) {
        console.warn('Firestore saveReview error:', e);
      }
    }

    fetch(`${this.apiBase}/api/evaluations/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: formId, teacherNote }),
    }).catch(console.error);
  }

  async deleteForm(formId) {
    if (!formId) return;
    this.forms = this.forms.filter((f) => f.id !== formId);
    if (typeof renderCurrentView === 'function') renderCurrentView();

    // 1. Firebase Firestore SDK üzerinden sil
    if (this.db) {
      try {
        await this.db.collection('evaluations').doc(formId).delete();
      } catch (e) {
        console.warn('Firestore SDK deleteForm error:', e);
      }
    }

    // 2. Doğrudan Firebase Firestore REST API üzerinden sil (%100 bulut silme garantisi)
    try {
      const encodedId = encodeURIComponent(formId);
      await fetch(
        `https://firestore.googleapis.com/v1/projects/ozel-app-4ee23/databases/(default)/documents/evaluations/${encodedId}`,
        { method: 'DELETE' }
      );
    } catch (e) {
      console.warn('Firestore REST deleteForm error:', e);
    }

    // 3. Yerel sunucudan (live_database.json) sil
    try {
      await fetch(`${this.apiBase}/api/evaluations/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: formId }),
      });
    } catch (e) {
      console.warn('Local server deleteForm error:', e);
    }
  }

  async deleteAllForms() {
    const oldForms = [...this.forms];
    this.forms = [];
    if (typeof renderCurrentView === 'function') renderCurrentView();

    for (const f of oldForms) {
      if (!f.id) continue;
      if (this.db) {
        this.db.collection('evaluations').doc(f.id).delete().catch(() => {});
      }
      const encodedId = encodeURIComponent(f.id);
      fetch(
        `https://firestore.googleapis.com/v1/projects/ozel-app-4ee23/databases/(default)/documents/evaluations/${encodedId}`,
        { method: 'DELETE' }
      ).catch(() => {});
    }

    try {
      await fetch(`${this.apiBase}/api/evaluations/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
    } catch (e) {
      console.warn('Local server deleteAllForms error:', e);
    }
  }

  // Tarifler
  _normalizeRecipe(r) {
    if (!r) return r;
    const oldPlaceholder = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600';
    if ((!r.imageUrl || r.imageUrl === oldPlaceholder) && r.coverImagePath) {
      r.imageUrl = r.coverImagePath;
    } else if ((!r.imageUrl || r.imageUrl === oldPlaceholder) && r.id && !r.id.startsWith('rec_')) {
      r.coverImagePath = `assets/images/lezzet/cover_${r.id}.jpg`;
      r.imageUrl = r.coverImagePath;
    }
    if (r.description === 'Temel Reis\\' || r.subtitle === 'Temel Reis\\') {
      const fullSub = "Temel Reis'in vazgeçilmez enerji deposu olan ıspanakla hem lezzetli hem de besleyici enfes bir çorba!";
      r.description = fullSub;
      r.subtitle = fullSub;
    }
    const isLezzetBook = Boolean(
      (r.coverImagePath && r.coverImagePath.includes('assets/images/lezzet/')) ||
      (r.imageUrl && r.imageUrl.includes('assets/images/lezzet/'))
    );
    if (isLezzetBook && Array.isArray(r.steps)) {
      r.steps = r.steps.map((s, idx) => {
        const stepImg = s.imageUrl || s.imagePath || `assets/images/lezzet/step_${r.id}_${idx + 1}.jpg`;
        return Object.assign({}, s, {
          imageUrl: stepImg,
          imagePath: stepImg,
        });
      });
    }
    return r;
  }

  getRecipes() {
    return this.recipes;
  }

  getRecipeById(id) {
    return this.recipes.find((r) => r.id === id);
  }

  async addRecipe(recipe) {
    recipe.id = recipe.id || ('rec_' + Date.now());
    const existing = this.recipes.findIndex((r) => r.id === recipe.id);
    if (existing >= 0) {
      this.recipes[existing] = recipe;
    } else {
      this.recipes.unshift(recipe);
    }

    if (this.db) {
      try {
        await this.db.collection('recipes').doc(recipe.id).set(recipe, { merge: true });
      } catch (e) {
        console.warn('Firestore addRecipe error:', e);
      }
    }

    fetch(`${this.apiBase}/api/recipes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(recipe),
    }).catch(console.error);

    return recipe;
  }

  // Görevler
  getTasks() {
    return this.tasks;
  }

  async addTask(task) {
    task.id = task.id || ('tsk_' + Date.now());
    task.isCompleted = false;
    task.createdAt = new Date().toISOString();

    const existingIdx = this.tasks.findIndex((t) => t.id === task.id);
    if (existingIdx >= 0) {
      this.tasks[existingIdx] = task;
    } else {
      this.tasks.unshift(task);
    }

    // 1. Firebase Firestore'a kaydet (Buluta gönder)
    if (this.db) {
      try {
        await this.db.collection('tasks').doc(task.id).set(task, { merge: true });
        console.log('🚀 Görev Firebase Bulutuna kaydedildi:', task.title);
      } catch (e) {
        console.warn('Firestore addTask error:', e);
      }
    }

    // 2. Yerel API'ye de gönder
    fetch(`${this.apiBase}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(task),
    }).catch(console.error);

    return task;
  }

  async toggleTaskCompletion(id) {
    const task = this.tasks.find((t) => t.id === id);
    if (task) {
      task.isCompleted = !task.isCompleted;
      if (this.db) {
        try {
          await this.db.collection('tasks').doc(id).update({ isCompleted: task.isCompleted });
        } catch (e) {
          console.warn('Firestore toggleTask error:', e);
        }
      }
    }
  }

  async deleteTask(id) {
    this.tasks = this.tasks.filter((t) => t.id !== id);
    if (this.db) {
      try {
        await this.db.collection('tasks').doc(id).delete();
      } catch (e) {
        console.warn('Firestore deleteTask error:', e);
      }
    }
    fetch(`${this.apiBase}/api/tasks/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }).catch(console.error);
  }

  // Takma Ad ve Ek Metodlar (Alias & Helpers)
  async saveRecipe(recipe) {
    return this.addRecipe(recipe);
  }

  async deleteRecipe(id) {
    this.recipes = this.recipes.filter((r) => r.id !== id);
    if (this.db) {
      try {
        await this.db.collection('recipes').doc(id).delete();
      } catch (e) {
        console.warn('Firestore deleteRecipe error:', e);
      }
    }
    fetch(`${this.apiBase}/api/recipes/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }).catch(console.error);
  }

  togglePublishRecipe(id) {
    const r = this.recipes.find((rec) => rec.id === id);
    if (r) {
      r.isPublishedToApp = !r.isPublishedToApp;
      if (this.db) {
        try {
          this.db.collection('recipes').doc(id).set(r, { merge: true });
        } catch (e) {
          console.warn('Firestore togglePublishRecipe error:', e);
        }
      }
      fetch(`${this.apiBase}/api/recipes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(r),
      }).catch(console.error);
    }
    return r;
  }

  toggleTaskComplete(id) {
    const task = this.tasks.find((t) => t.id === id);
    if (task) {
      task.isCompleted = !task.isCompleted;
      if (this.db) {
        try {
          this.db.collection('tasks').doc(id).update({ isCompleted: task.isCompleted });
        } catch (e) {
          console.warn('Firestore toggleTask error:', e);
        }
      }
      fetch(`${this.apiBase}/api/tasks/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, isCompleted: task.isCompleted }),
      }).catch(console.error);
    }
    return task;
  }

  async reviewForm(formId, teacherNote) {
    return this.saveReview(formId, teacherNote);
  }

  async clearAllToEmpty() {
    const oldStudents = [...this.students];
    const oldTeachers = [...this.teachers];
    const oldForms = [...this.forms];
    const oldTasks = [...this.tasks];

    this.students = [];
    this.teachers = [];
    this.forms = [];
    this.tasks = [];

    for (const f of oldForms) {
      if (f.id) {
        if (this.db) this.db.collection('evaluations').doc(f.id).delete().catch(() => {});
        fetch(`https://firestore.googleapis.com/v1/projects/ozel-app-4ee23/databases/(default)/documents/evaluations/${encodeURIComponent(f.id)}`, { method: 'DELETE' }).catch(() => {});
      }
    }
    for (const s of oldStudents) {
      if (s.id) {
        if (this.db) this.db.collection('students').doc(s.id).delete().catch(() => {});
        fetch(`https://firestore.googleapis.com/v1/projects/ozel-app-4ee23/databases/(default)/documents/students/${encodeURIComponent(s.id)}`, { method: 'DELETE' }).catch(() => {});
      }
    }
    for (const t of oldTeachers) {
      if (t.id) {
        if (this.db) this.db.collection('teachers').doc(t.id).delete().catch(() => {});
        fetch(`https://firestore.googleapis.com/v1/projects/ozel-app-4ee23/databases/(default)/documents/teachers/${encodeURIComponent(t.id)}`, { method: 'DELETE' }).catch(() => {});
      }
    }
    for (const tsk of oldTasks) {
      if (tsk.id) {
        if (this.db) this.db.collection('tasks').doc(tsk.id).delete().catch(() => {});
        fetch(`https://firestore.googleapis.com/v1/projects/ozel-app-4ee23/databases/(default)/documents/tasks/${encodeURIComponent(tsk.id)}`, { method: 'DELETE' }).catch(() => {});
      }
    }

    fetch(`${this.apiBase}/api/reset-data`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }).catch(console.error);
  }
}

// Instantiation
const dataService = new PanelDataService();
