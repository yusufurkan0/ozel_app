import 'package:flutter_test/flutter_test.dart';
import 'package:ozel_app/models/makaton_item.dart';
import 'package:ozel_app/services/ocr_translation_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final allItems = MakatonItem.all();
  final service = OcrTranslationService();

  group('OcrTranslationService Tests', () {
    test('Translates food and beverage phrases to Makaton cards', () {
      const text = 'Ben soğuk su ve yemek istiyorum, teşekkür ederim.';
      final items = service.translateTextToMakaton(text, allItems);

      final ids = items.map((i) => i.id).toList();
      expect(ids.contains('ben'), isTrue);
      expect(ids.contains('su'), isTrue);
      expect(ids.contains('yemek'), isTrue);
      expect(ids.contains('istiyorum'), isTrue);
      expect(ids.contains('tesekkurler'), isTrue);
    });

    test('Translates playground and polite request text', () {
      const text = 'Parkta oyun oynamak istiyoruz, lütfen izin ver!';
      final items = service.translateTextToMakaton(text, allItems);

      final ids = items.map((i) => i.id).toList();
      expect(ids.contains('park'), isTrue);
      expect(ids.contains('oyun'), isTrue);
      expect(ids.contains('istiyorum'), isTrue);
      expect(ids.contains('lutfen'), isTrue);
    });

    test('Translates health and doctor notes', () {
      const text = 'Hastaneye gidip doktora görüneceğiz, geçmiş olsun.';
      final items = service.translateTextToMakaton(text, allItems);

      final ids = items.map((i) => i.id).toList();
      expect(ids.contains('hastane'), isTrue);
    });

    test('Case insensitivity and punctuation resilience', () {
      const text = 'ANNE! BABA! LÜTFEN GEL...';
      final items = service.translateTextToMakaton(text, allItems);

      final ids = items.map((i) => i.id).toList();
      expect(ids.contains('anne'), isTrue);
      expect(ids.contains('baba'), isTrue);
      expect(ids.contains('lutfen'), isTrue);
      expect(ids.contains('gel'), isTrue);
    });

    test('Empty text returns empty list gracefully', () {
      final items = service.translateTextToMakaton('', allItems);
      expect(items.isEmpty, isTrue);
    });

    test('Detects English text accurately', () {
      expect(service.isLikelyEnglish('Turkish Journal of Education published quarterly'), isTrue);
      expect(service.isLikelyEnglish('Hello teacher I want water and food please'), isTrue);
      expect(service.isLikelyEnglish('Bu bir Türkçe metindir, parka gidiyoruz.'), isFalse);
    });

    test('Translates English words directly to Makaton cards', () {
      const engText = 'Please help me, I want water and food at school.';
      final items = service.translateTextToMakaton(engText, allItems);

      final ids = items.map((i) => i.id).toList();
      expect(ids.contains('lutfen'), isTrue);
      expect(ids.contains('yardim'), isTrue);
      expect(ids.contains('su'), isTrue);
      expect(ids.contains('yemek'), isTrue);
      expect(ids.contains('okul'), isTrue);
    });

    test('Translates English text to Turkish (with offline fallback resilience)', () async {
      final translation = await service.translateToTurkish('Turkish Journal of Education');
      expect(translation.isNotEmpty, isTrue);
      expect(translation.toLowerCase().contains('türkiye') || translation.toLowerCase().contains('dergi') || translation.toLowerCase().contains('eğitim'), isTrue);
    });

    test('Simplifies text for child cognition', () {
      final simplifiedPark = service.simplifyText('Parkta dikkat edilmesi gereken kurallar.');
      expect(simplifiedPark.contains('park') || simplifiedPark.contains('Park'), isTrue);

      final simplifiedWc = service.simplifyText('Bayanlar ve baylar umumi tuvalet girişi');
      expect(simplifiedWc.contains('tuvalet'), isTrue);
    });

    test('Returns rich demo scenarios for testing', () {
      final scenarios = service.getDemoScenarios();
      expect(scenarios.length >= 4, isTrue);

      for (final s in scenarios) {
        expect(s.title.isNotEmpty, isTrue);
        expect(s.sampleText.isNotEmpty, isTrue);
        expect(s.emoji.isNotEmpty, isTrue);
      }
    });
  });

  group('Real Market Price Tag & Receipt OCR Parser Tests', () {
    test('Foto 1: Kırmızı indirim etiketinde (3.1A, 185,00 eski, 95,00 TL yeni) 95 TL seçilmeli', () {
      final result = service.analyzePriceTagOrReceipt(
        rawText: '''
SON FIRSAT
WB - IOS USB KABLO 3.1 A 1MT
9995092
AW1-5
Mensei: Cin
185,00
95,00 TL
95 TL / ADET
Fiyat Degisim Tarihi 28/10/2026
1000 MM
''',
        lines: const [
          OcrLineObservation(text: 'SON FIRSAT', top: 0.08, height: 0.05),
          OcrLineObservation(text: 'WB - IOS USB KABLO 3.1 A 1MT', top: 0.21, height: 0.03),
          OcrLineObservation(text: '9995092', top: 0.29, height: 0.02),
          OcrLineObservation(text: '185,00', top: 0.39, height: 0.035),
          OcrLineObservation(text: '95,00 TL', top: 0.44, height: 0.065),
          OcrLineObservation(text: '95 TL / ADET', top: 0.47, height: 0.02),
          OcrLineObservation(text: 'Fiyat Degisim Tarihi 28/10/2026', top: 0.49, height: 0.015),
          OcrLineObservation(text: '1000 MM', top: 0.88, height: 0.03),
        ],
      );

      expect(result.isReceipt, isFalse);
      expect(result.primaryPrice, 95.0);
      expect(result.primaryIntPrice, 95);
      expect(result.candidates.contains(3.1), isFalse);
      expect(result.candidates.contains(1000.0), isFalse);
    });

    test('Foto 2: Kırmızı indirim etiketinde (4.1A, 215,00 eski, 45,00 TL yeni) 45 TL seçilmeli', () {
      final result = service.analyzePriceTagOrReceipt(
        rawText: '''
MR.DIY 4.1A CIKISLI HIZLI SARJ
KABLOSU MICRO USB 1 METRE
9999904
AW1-6
215,00
45,00 TL
45 TL / ADET
21/05/2026
4.1A
''',
        lines: const [
          OcrLineObservation(text: 'MR.DIY 4.1A CIKISLI HIZLI SARJ', top: 0.29, height: 0.025),
          OcrLineObservation(text: '215,00', top: 0.44, height: 0.03),
          OcrLineObservation(text: '45,00 TL', top: 0.48, height: 0.055),
          OcrLineObservation(text: '45 TL / ADET', top: 0.47, height: 0.015),
          OcrLineObservation(text: '4.1A', top: 0.85, height: 0.05),
        ],
      );

      expect(result.primaryPrice, 45.0);
      expect(result.candidates.contains(4.1), isFalse);
    });

    test('Foto 3: Binlik ayırıcılı 1.449,00 TL etiketi (alttaki 319,00 etiketine rağmen) 1449 TL okumalı', () {
      final result = service.analyzePriceTagOrReceipt(
        rawText: '''
MR.DIY MASA OYUN SET MINI
PINBALL
1.449,00 TL
319,00
''',
        lines: const [
          OcrLineObservation(text: 'MR.DIY MASA OYUN SET MINI', top: 0.36, height: 0.018),
          OcrLineObservation(text: '1.449,00 TL', top: 0.45, height: 0.032),
          OcrLineObservation(text: '319,00', top: 0.88, height: 0.015),
        ],
      );

      expect(result.primaryPrice, 1449.0);
      expect(result.primaryIntPrice, 1449);
    });

    test('Foto 4 & 5: Binlik ayırıcılı 2.859,00 TL ve 2859.00 TL/ADET etiketini barkod ve tarihe takılmadan 2859 TL okumalı', () {
      final result = service.analyzePriceTagOrReceipt(
        rawText: '''
STAR DAYANIKLI AHSAP OKEY TAKIMI
3805899
8694051010013
YERLI URETIM
AG5-6
Mensei: Turkiye
2.859,00 TL
2859.00 TL/ADET
Fiyat Degisim Tarihi : 23/10/2026
''',
        lines: const [
          OcrLineObservation(text: 'STAR DAYANIKLI AHSAP OKEY TAKIMI', top: 0.28, height: 0.022),
          OcrLineObservation(text: '8694051010013', top: 0.32, height: 0.014),
          OcrLineObservation(text: '2.859,00 TL', top: 0.39, height: 0.038),
          OcrLineObservation(text: '2859.00 TL/ADET', top: 0.40, height: 0.012),
          OcrLineObservation(text: 'Fiyat Degisim Tarihi : 23/10/2026', top: 0.41, height: 0.012),
        ],
      );

      expect(result.primaryPrice, 2859.0);
      expect(result.primaryIntPrice, 2859);
      expect(result.detectedName, 'STAR DAYANIKLI AHSAP OKEY TAKIMI');
    });

    test('Yüksek tutarlı binlik noktalı market fişinde (1.449,50) genel toplamı doğru okumalı', () {
      final result = service.analyzePriceTagOrReceipt(
        rawText: '''
MİGROS TİCARET A.Ş.
FİŞ NO: 0042
TOPKDV *241,58
TOPLAM *1.449,50
KREDİ KARTI *1.449,50
''',
      );

      expect(result.isReceipt, isTrue);
      expect(result.primaryPrice, 1449.50);
    });

    test('Gerçek Chrome Tesseract.js çıktısı: Foto 1 (185,00 vs 95,00/9500) -> 95 TL seçilmeli', () {
      final result = service.analyzePriceTagOrReceipt(
        rawText: '185,00\n185,00\noe 9500 |\n95,00 »',
        lines: const [
          OcrLineObservation(text: '185,00', top: 0.385, height: 0.030, confidence: 86.0, pass: 'redDeskew'),
          OcrLineObservation(text: '185,00', top: 0.390, height: 0.027, confidence: 84.0, pass: 'redFlat'),
          OcrLineObservation(text: 'oe 9500 |', top: 0.419, height: 0.087, confidence: 17.7, pass: 'redFlat'),
          OcrLineObservation(text: '95,00 »', top: 0.412, height: 0.061, confidence: 46.1, pass: 'redFull'),
        ],
      );
      expect(result.primaryPrice, 95.0);
    });

    test('Gerçek Chrome Tesseract.js çıktısı: Foto 2 (215.99, 585,00 düşük güven vs 45,00 yüksek güven) -> 45 TL seçilmeli', () {
      final result = service.analyzePriceTagOrReceipt(
        rawText: '215.99\nee 585,00 1\n45,00 -',
        lines: const [
          OcrLineObservation(text: '215.99', top: 0.437, height: 0.021, confidence: 63.7, pass: 'redDeskew'),
          OcrLineObservation(text: 'ee 585,00 1', top: 0.461, height: 0.047, confidence: 44.3, pass: 'redDeskew'),
          OcrLineObservation(text: '45,00 -', top: 0.462, height: 0.044, confidence: 66.1, pass: 'redFlat'),
        ],
      );
      expect(result.primaryPrice, 45.0);
    });

    test('Gerçek Chrome Tesseract.js çıktısı: Foto 3 (bulanık uzak raf etiketi: um 01440 90 ~) -> 1440+ TL yakalanmalı', () {
      final result = service.analyzePriceTagOrReceipt(
        rawText: 'um 01440 90 ~',
        lines: const [
          OcrLineObservation(text: 'um 01440 90 ~', top: 0.45, height: 0.03, confidence: 45.0, pass: 'shelfZoom'),
        ],
      );
      expect(result.primaryPrice, isNotNull);
      expect(result.primaryIntPrice, 1440);
    });

    test('Gerçek Chrome Tesseract.js çıktısı: Foto 4 (2850.00 vs 2.859,00 binlik noktalı) -> 2859 TL seçilmeli', () {
      final result = service.analyzePriceTagOrReceipt(
        rawText: '= 2850.00.\n-—2.859,00 5',
        lines: const [
          OcrLineObservation(text: '= 2850.00.', top: 0.40, height: 0.025, confidence: 52.0, pass: 'fullGray'),
          OcrLineObservation(text: '-—2.859,00 5', top: 0.39, height: 0.038, confidence: 68.0, pass: 'shelfZoom'),
        ],
      );
      expect(result.primaryPrice, 2859.0);
    });
  });
}
