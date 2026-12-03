import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';
import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';
import 'package:http/http.dart' as http;
import 'package:path_provider/path_provider.dart';
import '../models/makaton_item.dart';
import 'web_ocr_stub.dart'
    if (dart.library.js_interop) 'web_ocr_impl.dart';

/// Görseldeki tek bir OCR satırının metni ve normalize edilmiş (0..1) konum/punto bilgisi.
class OcrLineObservation {
  final String text;
  final double left;
  final double top;
  final double width;
  final double height;
  final double confidence;
  final String pass;

  const OcrLineObservation({
    required this.text,
    this.left = 0.0,
    this.top = 0.0,
    this.width = 0.0,
    this.height = 0.0,
    this.confidence = 0.0,
    this.pass = 'default',
  });
}

/// Raf Fiyat Etiketi ve Market Fişi Ortak Analiz Sonucu.
class PriceScanResult {
  final double? primaryPrice;
  final List<double> candidates;
  final String detectedName;
  final bool isReceipt;
  final String rawText;

  const PriceScanResult({
    required this.primaryPrice,
    required this.candidates,
    required this.detectedName,
    required this.isReceipt,
    required this.rawText,
  });

  int get primaryIntPrice => primaryPrice != null ? primaryPrice!.floor() : 0;
}

/// Görsel Tanıma ve Makaton Çeviri Sonucu Modeli.
class OcrTranslationResult {
  final String rawText;
  final String turkishText;
  final String simplifiedText;
  final List<MakatonItem> matchedMakatonItems;
  final String? imagePath;
  final bool isTranslated;

  const OcrTranslationResult({
    required this.rawText,
    required this.turkishText,
    required this.simplifiedText,
    required this.matchedMakatonItems,
    this.imagePath,
    this.isTranslated = false,
  });
}

/// Fiş Analiz ve Akıllı Tutar Çıkarma Modeli
class ReceiptAnalysisResult {
  final double? primaryTotal;
  final List<double> candidates;
  final String rawText;

  const ReceiptAnalysisResult({
    required this.primaryTotal,
    required this.candidates,
    required this.rawText,
  });
}

/// Örnek Demo Senaryosu (Kamera olmadan test & pratik yapabilmek için).
class OcrDemoScenario {
  final String title;
  final String emoji;
  final String subtitle;
  final String sampleText;

  const OcrDemoScenario({
    required this.title,
    required this.emoji,
    required this.subtitle,
    required this.sampleText,
  });
}

/// Optik Karakter Tanıma (OCR) ve Makaton Sembol Çevirici Servisi.
///
/// Google ML Kit ile resimdeki metinleri tanır, Türkçe doğal dilde analiz eder
/// ve özel eğitim için görsel Makaton kartlarına dönüştürür.
class OcrTranslationService {
  static final OcrTranslationService _instance =
      OcrTranslationService._internal();
  factory OcrTranslationService() => _instance;
  OcrTranslationService._internal();

  TextRecognizer? _cachedRecognizer;
  TextRecognizer get _textRecognizer =>
      _cachedRecognizer ??= TextRecognizer(script: TextRecognitionScript.latin);

  /// Resim dosyasından metin tanıma (OCR).
  Future<String> recognizeText(String imagePath) async {
    if (imagePath.isEmpty) return '';

    // Web (Chrome / Tarayıcı) ortamında tarayıcı içi Tesseract.js çalışır
    if (kIsWeb) {
      return await recognizeWebText(imagePath);
    }

    try {
      final file = File(imagePath);
      if (!await file.exists()) {
        debugPrint('OCR: Dosya bulunamadı: $imagePath');
        return '';
      }

      final inputImage = InputImage.fromFilePath(imagePath);
      final RecognizedText recognizedText =
          await _textRecognizer.processImage(inputImage);
      return recognizedText.text.trim();
    } catch (e) {
      debugPrint('OCR Text Recognition hatası (fallback devrede): $e');
      return '';
    }
  }

  /// Market fişleri için konumsal (Bounding Box) hizalamalı metin tanıma.
  /// Sol sütundaki metin (örn. TOPLAM) ile sağ sütundaki fiyatı (*427,42)
  /// dikey koordinat yakınlığına göre aynı satırda birleştirir.
  Future<String> recognizeReceiptText(String imagePath) async {
    if (imagePath.isEmpty) return '';

    if (kIsWeb) {
      return await recognizeWebText(imagePath);
    }

    try {
      final file = File(imagePath);
      if (!await file.exists()) {
        debugPrint('Receipt OCR: Dosya bulunamadı: $imagePath');
        return '';
      }

      final inputImage = InputImage.fromFilePath(imagePath);
      final RecognizedText recognizedText =
          await _textRecognizer.processImage(inputImage);

      // Tüm satırları kutularıyla topla
      final allLines = <TextLine>[];
      for (final block in recognizedText.blocks) {
        allLines.addAll(block.lines);
      }

      if (allLines.isEmpty) {
        return recognizedText.text.trim();
      }

      // Satırları Y eksenine (üstten alta) göre sırala
      allLines.sort((a, b) => a.boundingBox.top.compareTo(b.boundingBox.top));

      // Benzer dikey hizada (Y ekseninde) olan satırları grupla ve soldan sağa birleştir
      final mergedRows = <String>[];
      final visited = <TextLine>{};

      for (int i = 0; i < allLines.length; i++) {
        final current = allLines[i];
        if (visited.contains(current)) continue;

        final rowGroup = <TextLine>[current];
        visited.add(current);

        final currentY = current.boundingBox.center.dy;
        final currentH = current.boundingBox.height;
        final yTolerance = (currentH * 1.3).clamp(10.0, 50.0);

        for (int j = i + 1; j < allLines.length; j++) {
          final other = allLines[j];
          if (visited.contains(other)) continue;

          final otherY = other.boundingBox.center.dy;
          final isVerticalOverlap = (other.boundingBox.bottom >= current.boundingBox.top &&
                                     other.boundingBox.top <= current.boundingBox.bottom);
          final isCenterClose = (otherY - currentY).abs() <= yTolerance;

          if (isVerticalOverlap || isCenterClose) {
            rowGroup.add(other);
            visited.add(other);
          }
        }

        // Aynı yatay gruptakileri X ekseninde soldan sağa diz
        rowGroup.sort((a, b) => a.boundingBox.left.compareTo(b.boundingBox.left));
        mergedRows.add(rowGroup.map((l) => l.text.trim()).join('   '));
      }

      final structuredText = mergedRows.join('\n');
      return '$structuredText\n---\n${recognizedText.text.trim()}';
    } catch (e) {
      debugPrint('Receipt OCR hatası: $e');
      return await recognizeText(imagePath);
    }
  }

  /// Hem Raf Fiyat Etiketi hem Market Fişi için yüksek doğruluklu 2 geçişli OCR taraması.
  /// - Web'de: Canvas kontrast + kırmızı kanal ön-işleme + Tesseract.js bbox çıktısı
  /// - Mobilde: Google ML Kit + satır punto/konum analizi + kırmızı etiketler için 2. geçiş kırmızı kanal taraması
  Future<PriceScanResult> scanPriceTagOrReceipt(String imagePath) async {
    if (imagePath.isEmpty) {
      return const PriceScanResult(
        primaryPrice: null,
        candidates: [],
        detectedName: 'Market Ürünü',
        isReceipt: false,
        rawText: '',
      );
    }

    if (kIsWeb) {
      final jsonStr = await recognizeWebStructuredJson(imagePath);
      if (jsonStr.isNotEmpty) {
        try {
          final decoded = jsonDecode(jsonStr);
          if (decoded is Map<String, dynamic>) {
            final rawText = (decoded['rawText'] ?? '').toString().trim();
            final rawLines = decoded['lines'] as List? ?? const [];
            if (rawText.isNotEmpty || rawLines.isNotEmpty) {
              final observations = <OcrLineObservation>[];
              for (final item in rawLines) {
                if (item is Map) {
                  final t = (item['text'] ?? '').toString().trim();
                  if (t.isEmpty) continue;
                  observations.add(
                    OcrLineObservation(
                      text: t,
                      left: (item['left'] as num?)?.toDouble() ?? 0.0,
                      top: (item['top'] as num?)?.toDouble() ?? 0.0,
                      width: (item['width'] as num?)?.toDouble() ?? 0.0,
                      height: (item['height'] as num?)?.toDouble() ?? 0.0,
                      confidence: (item['confidence'] as num?)?.toDouble() ?? 0.0,
                      pass: (item['pass'] ?? 'web').toString(),
                    ),
                  );
                }
              }
              return analyzePriceTagOrReceipt(rawText: rawText, lines: observations);
            }
          }
        } catch (e) {
          debugPrint('Web Structured OCR parse hatası: $e');
        }
      }
      final fallbackText = await recognizeWebText(imagePath);
      return analyzePriceTagOrReceipt(rawText: fallbackText);
    }

    // Mobil (Android / iOS): Google ML Kit + BoundingBox + Kırmızı Etiket 2. Geçişi
    try {
      final file = File(imagePath);
      if (!await file.exists()) {
        return const PriceScanResult(
          primaryPrice: null,
          candidates: [],
          detectedName: 'Market Ürünü',
          isReceipt: false,
          rawText: '',
        );
      }

      final pass1 = await _runMlKitStructuredPass(imagePath, passName: 'original');
      final allObservations = <OcrLineObservation>[...pass1.lines];
      var combinedRawText = pass1.structuredText;

      final preliminary = analyzePriceTagOrReceipt(
        rawText: combinedRawText,
        lines: allObservations,
      );

      // Eğer kırmızı etiket yoğunluğu yüksekse VEYA ilk geçişte net fiyat bulunamadıysa 2. geçiş (kırmızı kanal) yap
      final redPrep = await _prepareRedChannelImage(imagePath);
      final shouldRunPass2 = redPrep != null &&
          (redPrep.redRatio > 0.04 || preliminary.primaryPrice == null);

      if (shouldRunPass2) {
        try {
          final pass2 = await _runMlKitStructuredPass(
            redPrep.file.path,
            passName: 'redChannel',
          );
          allObservations.addAll(pass2.lines);
          if (pass2.structuredText.isNotEmpty) {
            combinedRawText = combinedRawText.isEmpty
                ? pass2.structuredText
                : '$combinedRawText\n---\n${pass2.structuredText}';
          }
        } finally {
          try {
            if (await redPrep.file.exists()) await redPrep.file.delete();
          } catch (_) {}
        }
      } else if (redPrep != null) {
        try {
          if (await redPrep.file.exists()) await redPrep.file.delete();
        } catch (_) {}
      }

      return analyzePriceTagOrReceipt(
        rawText: combinedRawText,
        lines: allObservations,
      );
    } catch (e) {
      debugPrint('scanPriceTagOrReceipt hatası: $e');
      final rawText = await recognizeReceiptText(imagePath);
      return analyzePriceTagOrReceipt(rawText: rawText);
    }
  }

  Future<({String structuredText, List<OcrLineObservation> lines})> _runMlKitStructuredPass(
    String imagePath, {
    required String passName,
  }) async {
    final inputImage = InputImage.fromFilePath(imagePath);
    final RecognizedText recognizedText =
        await _textRecognizer.processImage(inputImage);

    final allLines = <TextLine>[];
    for (final block in recognizedText.blocks) {
      allLines.addAll(block.lines);
    }

    if (allLines.isEmpty) {
      return (structuredText: recognizedText.text.trim(), lines: <OcrLineObservation>[]);
    }

    // Görüntü boyutlarını kutulardan güvenli şekilde tahmin et (normalize 0..1 koordinat için)
    double maxRight = 1.0;
    double maxBottom = 1.0;
    for (final l in allLines) {
      if (l.boundingBox.right > maxRight) maxRight = l.boundingBox.right;
      if (l.boundingBox.bottom > maxBottom) maxBottom = l.boundingBox.bottom;
    }

    // Aynı yatay satırdaki parçaları birleştir (örn: "95,00" ile "TL" yan yana ayrı bloksa!)
    allLines.sort((a, b) => a.boundingBox.top.compareTo(b.boundingBox.top));
    final mergedRows = <String>[];
    final observations = <OcrLineObservation>[];
    final visited = <TextLine>{};

    for (int i = 0; i < allLines.length; i++) {
      final current = allLines[i];
      if (visited.contains(current)) continue;

      final rowGroup = <TextLine>[current];
      visited.add(current);

      final currentY = current.boundingBox.center.dy;
      final currentH = current.boundingBox.height;
      final yTolerance = (currentH * 1.15).clamp(8.0, 48.0);

      for (int j = i + 1; j < allLines.length; j++) {
        final other = allLines[j];
        if (visited.contains(other)) continue;

        final otherY = other.boundingBox.center.dy;
        final isVerticalOverlap = (other.boundingBox.bottom >= current.boundingBox.top &&
            other.boundingBox.top <= current.boundingBox.bottom);
        final isCenterClose = (otherY - currentY).abs() <= yTolerance;

        if (isVerticalOverlap || isCenterClose) {
          rowGroup.add(other);
          visited.add(other);
        }
      }

      rowGroup.sort((a, b) => a.boundingBox.left.compareTo(b.boundingBox.left));
      final mergedText = rowGroup.map((l) => l.text.trim()).where((s) => s.isNotEmpty).join(' ');
      if (mergedText.isEmpty) continue;
      mergedRows.add(mergedText);

      // Satırdaki en yüksek öğenin punto yüksekliğini koru (örn. büyük "95,00" + küçük "TL")
      double minL = rowGroup.first.boundingBox.left;
      double minT = rowGroup.first.boundingBox.top;
      double maxR = rowGroup.first.boundingBox.right;
      double maxB = rowGroup.first.boundingBox.bottom;
      double maxLineH = rowGroup.first.boundingBox.height;
      for (final item in rowGroup) {
        if (item.boundingBox.left < minL) minL = item.boundingBox.left;
        if (item.boundingBox.top < minT) minT = item.boundingBox.top;
        if (item.boundingBox.right > maxR) maxR = item.boundingBox.right;
        if (item.boundingBox.bottom > maxB) maxB = item.boundingBox.bottom;
        if (item.boundingBox.height > maxLineH) maxLineH = item.boundingBox.height;
      }

      observations.add(
        OcrLineObservation(
          text: mergedText,
          left: minL / maxRight,
          top: minT / maxBottom,
          width: (maxR - minL) / maxRight,
          height: maxLineH / maxBottom,
          pass: passName,
        ),
      );
    }

    return (
      structuredText: mergedRows.join('\n'),
      lines: observations,
    );
  }

  /// Kırmızı "SON FIRSAT / İNDİRİM" etiketleri için kırmızı kanalı çıkarıp kontrast artırır.
  /// Kırmızı zemin bembeyaz, siyah rakamlar simsiyah hale gelir.
  Future<({File file, double redRatio})?> _prepareRedChannelImage(String sourcePath) async {
    try {
      final bytes = await File(sourcePath).readAsBytes();
      final codec = await ui.instantiateImageCodec(bytes, targetWidth: 1600);
      final frame = await codec.getNextFrame();
      final img = frame.image;
      final w = img.width;
      final h = img.height;
      final byteData = await img.toByteData(format: ui.ImageByteFormat.rawRgba);
      img.dispose();
      if (byteData == null) return null;

      final rgba = Uint8List.fromList(byteData.buffer.asUint8List());
      final totalPixels = w * h;
      int redPixels = 0;
      int minR = 255;
      int maxR = 0;

      for (int i = 0; i < rgba.length; i += 4) {
        final r = rgba[i];
        final g = rgba[i + 1];
        final b = rgba[i + 2];
        if (r > 135 && (r - g) > 55 && (r - b) > 55) {
          redPixels++;
        }
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
      }

      final redRatio = redPixels / math.max(1, totalPixels);
      final range = math.max(1, maxR - minR);

      for (int i = 0; i < rgba.length; i += 4) {
        final r = rgba[i];
        final norm = ((r - minR) * 255.0) / range;
        final stretched = ((norm - 128.0) * 1.55 + 128.0).round().clamp(0, 255);
        rgba[i] = stretched;
        rgba[i + 1] = stretched;
        rgba[i + 2] = stretched;
        rgba[i + 3] = 255;
      }

      final completer = Completer<ui.Image>();
      ui.decodeImageFromPixels(
        rgba,
        w,
        h,
        ui.PixelFormat.rgba8888,
        completer.complete,
      );
      final processedImg = await completer.future;
      final pngBytes = await processedImg.toByteData(format: ui.ImageByteFormat.png);
      processedImg.dispose();
      if (pngBytes == null) return null;

      final tempDir = await getTemporaryDirectory();
      final outFile = File(
        '${tempDir.path}${Platform.pathSeparator}ocr_red_${DateTime.now().millisecondsSinceEpoch}.png',
      );
      await outFile.writeAsBytes(pngBytes.buffer.asUint8List());
      return (file: outFile, redRatio: redRatio);
    } catch (e) {
      debugPrint('Kırmızı kanal ön-işleme atlandı: $e');
      return null;
    }
  }

  /// Raf Fiyat Etiketi veya Market Fişi metnini (+ varsa punto/konum gözlemlerini) analiz eder.
  /// - Binlik ayırıcılı fiyatları (1.449,00 TL, 2.859,00 TL) tam okur.
  /// - Amper/ölçü (3.1A, 4.1A, 1MT, 1000MM), tarih (28/10/2026) ve barkodları (8694051010013) kesin eler.
  /// - Kırmızı indirim etiketlerindeki üstü çizili eski fiyatı (185,00 / 215,00) ayırt edip güncel fiyatı (95,00 / 45,00) seçer.
  PriceScanResult analyzePriceTagOrReceipt({
    required String rawText,
    List<OcrLineObservation> lines = const [],
  }) {
    final normalizedAll = _normalizeTurkishForReceiptOcr(rawText);

    // 1) Fiş mi kontrol et
    final isReceipt = normalizedAll.contains('FIS NO') ||
        normalizedAll.contains('TOPKDV') ||
        normalizedAll.contains('GENEL TOPLAM') ||
        normalizedAll.contains('TOPLAM') ||
        normalizedAll.contains('KURUMLAR V.D') ||
        normalizedAll.contains('KASIYER');

    if (isReceipt) {
      final receiptAnalysis = analyzeReceipt(rawText);
      String receiptName = 'Market Alışveriş Fişi 🧾';
      if (normalizedAll.contains('SOK')) {
        receiptName = 'ŞOK Market Fişi 🧾';
      } else if (normalizedAll.contains('BIM')) {
        receiptName = 'BİM Market Fişi 🧾';
      } else if (normalizedAll.contains('A101')) {
        receiptName = 'A101 Market Fişi 🧾';
      } else if (normalizedAll.contains('MIGROS')) {
        receiptName = 'Migros Market Fişi 🧾';
      }
      return PriceScanResult(
        primaryPrice: receiptAnalysis.primaryTotal,
        candidates: receiptAnalysis.candidates,
        detectedName: receiptName,
        isReceipt: true,
        rawText: rawText,
      );
    }

    // 2) Raf Fiyat Etiketi Analizi
    final obsList = lines.isNotEmpty
        ? lines
        : rawText
            .split('\n')
            .map((l) => l.trim())
            .where((l) => l.isNotEmpty && l != '---')
            .toList()
            .asMap()
            .entries
            .map((e) => OcrLineObservation(
                  text: e.value,
                  top: e.key / 20.0,
                  height: 0.0,
                ))
            .toList();

    // En yüksek puntoyu bul (normalize etmek için)
    double maxHeight = 0.0;
    for (final o in obsList) {
      if (o.height > maxHeight) maxHeight = o.height;
    }

    // Her fiyat oluşumunu konumu ve bağlamıyla topla
    final occurrences = <({
      double price,
      int lineIndex,
      double top,
      double left,
      double height,
      double confidence,
      bool hasCurrency,
      bool isUnitPriceLine,
      bool hasTwoDecimals,
      bool hasThousandsDot,
      String lineText,
    })>[];

    final unitPriceValues = <int>{};

    for (int idx = 0; idx < obsList.length; idx++) {
      final obs = obsList[idx];
      final line = obs.text;
      final upper = _normalizeTurkishForReceiptOcr(line);

      // Barkod / tarih / menşei / değişim tarihi satırlarını atla
      if (upper.contains('DEGISIM TARIH') ||
          upper.contains('FIYAT DEGISIM') ||
          upper.contains('MENSEI') ||
          upper.contains('MENSE')) {
        continue;
      }

      final isUnitPriceLine = RegExp(r'(?:TL|₺)\s*/\s*(?:ADET|KG|LT|GR|MT|M)\b', caseSensitive: false).hasMatch(upper) ||
          RegExp(r'\b(?:ADET|BIRIM)\b', caseSensitive: false).hasMatch(upper);

      final hasCurrency = RegExp(r'(?:TL|₺|TRY|\bTU\b|\bTI\b)', caseSensitive: false).hasMatch(line);

      final extracted = extractPricesFromTagLine(line);
      for (final hit in extracted) {
        if (isUnitPriceLine) {
          unitPriceValues.add(hit.price.round());
        }
        occurrences.add((
          price: hit.price,
          lineIndex: idx,
          top: obs.top,
          left: obs.left,
          height: obs.height,
          confidence: obs.confidence,
          hasCurrency: hasCurrency || hit.hasCurrency,
          isUnitPriceLine: isUnitPriceLine,
          hasTwoDecimals: hit.hasTwoDecimals,
          hasThousandsDot: hit.hasThousandsDot,
          lineText: line,
        ));
      }
    }

    if (occurrences.isEmpty) {
      return PriceScanResult(
        primaryPrice: null,
        candidates: const [],
        detectedName: _extractProductNameFromTag(rawText, obsList),
        isReceipt: false,
        rawText: rawText,
      );
    }

    // Her benzersiz fiyat adayını puanla
    final scoreByPrice = <double, double>{};

    for (final occ in occurrences) {
      double score = 0.0;

      // A) Punto / yazı yüksekliği puanı (en büyük puntolu fiyat en yüksek puanı alır!)
      if (maxHeight > 0.0 && occ.height > 0.0) {
        final relHeight = (occ.height / maxHeight).clamp(0.0, 1.0);
        score += relHeight * 125.0;
      }

      // A2) OCR okuma güveni puanı (Tesseract confidence 0..100)
      if (occ.confidence > 0.0) {
        score += (occ.confidence.clamp(0.0, 100.0) / 100.0) * 55.0;
      }

      // B) Para birimi (TL / ₺) puanı
      if (occ.hasCurrency) {
        score += 90.0;
      }

      // B2) Binlik ayırıcılı gerçek fiyat formatı (örn. "2.859,00") bonusu
      if (occ.hasThousandsDot) {
        score += 45.0;
      }

      // C) Birim fiyat teyidi (örn. "95 TL / ADET" veya "2859.00 TL/ADET" ile aynı ana fiyat!)
      if (!occ.isUnitPriceLine && unitPriceValues.contains(occ.price.round())) {
        score += 85.0;
      }
      if (occ.isUnitPriceLine) {
        // Tek başına birim fiyat satırı da yedek olarak geçerlidir ama ana büyük fiyat tercih edilir
        score += 40.0;
      }

      // D) İki haneli kuruş biçimi (",00", ",90", ".00")
      if (occ.hasTwoDecimals) {
        score += 35.0;
      }

      // E) Merkez / ana etiket bölgesi bonusu (çok altta/kenarda kalan başka raf etiketine karşı)
      if (occ.top > 0.0 && occ.top < 0.78) {
        score += 20.0;
      } else if (occ.top >= 0.80) {
        score -= 35.0;
      }

      // F) Üstü çizili / eski fiyat tespiti:
      // Bu adayın hemen altında daha düşük değerde VE (daha büyük puntolu veya TL etiketli) bir fiyat varsa
      // bu aday eski (üstü çizili) fiyattır -> güçlü ceza!
      final isLikelyStruckOldPrice = occurrences.any((other) {
        if ((other.price - occ.price).abs() < 0.01) return false;
        if (other.isUnitPriceLine) return false;
        final isBelow = (maxHeight > 0 && other.top > 0 && occ.top > 0)
            ? (other.top > occ.top && (other.top - occ.top) < 0.25)
            : (other.lineIndex > occ.lineIndex && (other.lineIndex - occ.lineIndex) <= 3);
        final otherIsCheaper = other.price < occ.price;
        final otherLooksMain = other.hasCurrency ||
            (maxHeight > 0 && other.height > occ.height * 1.15) ||
            unitPriceValues.contains(other.price.round());
        return isBelow && otherIsCheaper && otherLooksMain;
      });

      if (isLikelyStruckOldPrice && !unitPriceValues.contains(occ.price.round())) {
        score -= 115.0;
      }

      // Aynı fiyat 2 geçişte (enhanced + redChannel) birden çıktıysa güven bonusu
      if (scoreByPrice.containsKey(occ.price)) {
        final prev = scoreByPrice[occ.price]!;
        scoreByPrice[occ.price] = math.max(prev, score) + 25.0;
      } else {
        scoreByPrice[occ.price] = score;
      }
    }

    final sortedCandidates = scoreByPrice.keys.toList()
      ..sort((a, b) {
        final diff = (scoreByPrice[b] ?? 0).compareTo(scoreByPrice[a] ?? 0);
        if (diff != 0) return diff;
        return b.compareTo(a);
      });

    return PriceScanResult(
      primaryPrice: sortedCandidates.isNotEmpty ? sortedCandidates.first : null,
      candidates: sortedCandidates.take(6).toList(),
      detectedName: _extractProductNameFromTag(rawText, obsList),
      isReceipt: false,
      rawText: rawText,
    );
  }

  /// Bir raf etiketi satırından teknik birimleri/tarihleri/barkodları eleyerek gerçek fiyatları çıkarır.
  List<({double price, bool hasCurrency, bool hasTwoDecimals, bool hasThousandsDot})> extractPricesFromTagLine(String line) {
    if (line.trim().isEmpty) return [];

    // 1. Önce tarih, saat, KDV oranı, teknik birim ve 7+ haneli barkodları satırdan maskele
    var cleaned = line;
    // Tarihler: 28/10/2026, 23.10.2026, 21-05-2026
    cleaned = cleaned.replaceAll(RegExp(r'\b\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{2,4}\b'), ' ');
    // Saatler: 14:35, 14:35:20
    cleaned = cleaned.replaceAll(RegExp(r'\b\d{1,2}:\d{2}(?::\d{2})?\b'), ' ');
    // Yüzde / KDV oranları: %18, %20, %10
    cleaned = cleaned.replaceAll(RegExp(r'%\s*\d+(?:[\.,]\d+)?'), ' ');
    // Teknik birimler (3.1A, 4.1 A, 1MT, 1000 MM, 1L, 500GR, 250ML, 12V, 20W, 64GB, vb.)
    cleaned = cleaned.replaceAll(
      RegExp(
        r'(?<!\d)\d+(?:[\.,]\d+)?\s*(?:MAH|GHZ|MHZ|KHZ|HZ|MM|CM|MT|ML|LT|GR|KG|GB|MB|TB|KW|PX|RPM|INCH|M|L|G|A|V|W)\b',
        caseSensitive: false,
      ),
      ' ',
    );
    // Ürün raf/model kodları (AW1-5, AG5-6, WB-B218, B3, E1)
    cleaned = cleaned.replaceAll(RegExp(r'\b[A-Za-z]{1,4}\d+(?:-\d+)?\b'), ' ');
    // 7 veya daha fazla haneli barkod / stok numaraları (8694051010013, 9995092, 3805899)
    cleaned = cleaned.replaceAll(RegExp(r'(?<!\d)\d{7,}(?!\d)'), ' ');

    final results = <({double price, bool hasCurrency, bool hasTwoDecimals, bool hasThousandsDot})>[];
    final seenSpans = <(int, int)>[];

    bool overlaps(int start, int end) {
      return seenSpans.any((s) => start < s.$2 && end > s.$1);
    }

    // Kalıp 1: Türkiye binlik ayırıcılı ondalık fiyat (1.449,00 | 2.859,00 | 1,449,00 | 1 449,00 | 1,449.00)
    final thousandsReg = RegExp(
      r'(?:₺|TL)?\s*(\d{1,3}(?:[\.,\s]\d{3})+[\.,]\d{2})\s*(TL|₺)?(?!\d)',
      caseSensitive: false,
    );
    for (final m in thousandsReg.allMatches(cleaned)) {
      if (overlaps(m.start, m.end)) continue;
      final val = parseReceiptPrice(m.group(1));
      if (val != null && val >= 0.5 && val <= 250000) {
        final hasCurr = (m.group(2) != null) || m.group(0)!.contains('₺') || m.group(0)!.toUpperCase().contains('TL');
        results.add((price: val, hasCurrency: hasCurr, hasTwoDecimals: true, hasThousandsDot: true));
        seenSpans.add((m.start, m.end));
      }
    }

    // Kalıp 2: Standart 2 ondalıklı fiyat (95,00 | 45,00 | 2859.00 | 24,90 | 95, 00)
    final decimalReg = RegExp(
      r'(?:₺|TL)?\s*(\d{1,6}[\.,]\s?\d{2})\s*(TL|₺)?(?!\d)',
      caseSensitive: false,
    );
    for (final m in decimalReg.allMatches(cleaned)) {
      if (overlaps(m.start, m.end)) continue;
      final val = parseReceiptPrice(m.group(1));
      if (val != null && val >= 0.5 && val <= 250000) {
        final hasCurr = (m.group(2) != null) || m.group(0)!.contains('₺') || m.group(0)!.toUpperCase().contains('TL');
        results.add((price: val, hasCurrency: hasCurr, hasTwoDecimals: true, hasThousandsDot: false));
        seenSpans.add((m.start, m.end));
      }
    }

    // Kalıp 2b: Bulanık etikette virgülü boşluk okunmuş fiyat (örn. "95 00 TL" veya "01440 90")
    final spacedCentsReg = RegExp(
      r'(?<!\d)0?(\d{1,3}(?:\.\d{3})*|[1-9]\d{1,3})\s+(00|50|90|95|99)(?:\s*(TL|₺))?(?!\d)',
      caseSensitive: false,
    );
    for (final m in spacedCentsReg.allMatches(cleaned)) {
      if (overlaps(m.start, m.end)) continue;
      final merged = '${m.group(1)},${m.group(2)}';
      final val = parseReceiptPrice(merged);
      if (val != null && val >= 5.0 && val <= 250000) {
        results.add((price: val, hasCurrency: m.group(3) != null, hasTwoDecimals: true, hasThousandsDot: false));
        seenSpans.add((m.start, m.end));
      }
    }

    // Kalıp 3: Yanında doğrudan TL, ₺ veya OCR bozulması (TU/TI) bulunan tam sayı (95 TL | 45 TL / ADET | ₺150 | 1.449 TL)
    final currencyIntReg = RegExp(
      r'(?:(₺|TL)\s*(\d{1,3}(?:\.\d{3})+|\d{1,6})|(\d{1,3}(?:\.\d{3})+|\d{1,6})\s*(TL|₺|TU\b|TI\b))(?!\d)',
      caseSensitive: false,
    );
    for (final m in currencyIntReg.allMatches(cleaned)) {
      if (overlaps(m.start, m.end)) continue;
      final rawNum = m.group(2) ?? m.group(3);
      final val = parseReceiptPrice(rawNum);
      if (val != null && val >= 1.0 && val <= 250000) {
        results.add((price: val, hasCurrency: true, hasTwoDecimals: false, hasThousandsDot: false));
        seenSpans.add((m.start, m.end));
      }
    }

    // Kalıp 4 (Bulanık Etiket Kurtarma): Virgülü silikleşip birleşmiş kuruşlu fiyat (örn. "144900" -> 1449.00, "9500" -> 95.00)
    if (results.isEmpty) {
      final mergedCentsReg = RegExp(r'(?<!\d)([1-9]\d{1,3})00(?!\d)');
      for (final m in mergedCentsReg.allMatches(cleaned)) {
        if (overlaps(m.start, m.end)) continue;
        final fullStr = m.group(0)!;
        if (fullStr == '1000' || fullStr == '2000' || fullStr == '3000') continue;
        final liraPart = double.tryParse(m.group(1)!);
        if (liraPart != null && liraPart >= 10 && liraPart <= 9999) {
          results.add((price: liraPart, hasCurrency: false, hasTwoDecimals: false, hasThousandsDot: false));
          seenSpans.add((m.start, m.end));
        }
      }
    }

    return results;
  }

  String _extractProductNameFromTag(String rawText, List<OcrLineObservation> obsList) {
    final lower = rawText.toLowerCase();
    const commonItems = [
      'ekmek', 'süt', 'peynir', 'yoğurt', 'yumurta', 'zeytin', 'makarna',
      'pirinç', 'çay', 'kahve', 'şeker', 'tuz', 'yağ', 'bisküvi', 'çikolata',
      'su', 'elma', 'muz', 'domates', 'salatalık', 'patates', 'soğan', 'deterjan',
      'sabun', 'şampuan', 'diş macunu', 'peçete', 'meyve suyu', 'baget', 'piliç', 'dana',
    ];
    for (final item in commonItems) {
      if (RegExp('(?:^|\\s)$item(?:\\s|\$)', caseSensitive: false).hasMatch(lower)) {
        return item[0].toUpperCase() + item.substring(1);
      }
    }

    // Üst satırlardan gerçek etiket ürün başlığını yakala (örn. "WB - IOS USB KABLO", "STAR DAYANIKLI AHSAP OKEY")
    const ignoreKeywords = [
      'SON FIRSAT', 'YERLI URETIM', 'KDV DAHIL', 'FIYAT DEGISIM', 'MENSEI',
      'ADET', 'TL', 'INDIRIM', 'KAMPANYA',
    ];
    for (final obs in obsList) {
      final line = obs.text.trim();
      if (line.length < 4 || line.length > 48) continue;
      final upper = _normalizeTurkishForReceiptOcr(line);
      if (ignoreKeywords.any((kw) => upper == kw || upper.startsWith(kw))) continue;
      // Sadece sayı/sembol veya barkod/fiyat satırı olmasın
      final letterCount = RegExp(r'[A-Za-zÇĞİÖŞÜçğıöşü]').allMatches(line).length;
      if (letterCount >= 4 && !RegExp(r'\d{1,3}(?:\.\d{3})*[\.,]\d{2}').hasMatch(line)) {
        return line;
      }
    }

    return 'Market Ürünü';
  }

  /// Türk market fişlerinden genel toplamı ve alternatif fiyat adaylarını hassas biçimde çıkarır.
  ReceiptAnalysisResult analyzeReceipt(String rawText) {
    if (rawText.trim().isEmpty) {
      return const ReceiptAnalysisResult(primaryTotal: null, candidates: [], rawText: '');
    }

    final cleanedLines = rawText
        .split('\n')
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty && l != '---')
        .toList();

    double? detectedTotal;
    final allFoundPrices = <double>[];
    final candidateScores = <double, int>{};

    for (int i = cleanedLines.length - 1; i >= 0; i--) {
      final line = cleanedLines[i];
      final upper = _normalizeTurkishForReceiptOcr(line);

      // KDV toplamı satırını atla
      if (upper.contains('TOPKDV') || upper.contains('KDV TOPLAM') || upper.contains('TOP. KDV')) {
        continue;
      }

      final isTotalKeyword = upper.contains('TOPLAM') ||
          upper.contains('GENEL TOPLAM') ||
          upper.contains('T O P L A M') ||
          upper.contains('TOPL AM') ||
          upper.contains('TOP.TUTAR') ||
          upper.contains('TOPLAM TUTAR') ||
          upper.contains('ODENECEK') ||
          upper.contains('ÖDENECEK') ||
          upper.contains('TUTAR') ||
          upper.contains('TOTAL') ||
          upper.contains('NAKIT') ||
          upper.contains('NAKİT') ||
          upper.contains('KREDI') ||
          upper.contains('KREDİ');

      final linePrices = extractPricesFromReceiptLine(line);
      for (final p in linePrices) {
        if (!allFoundPrices.contains(p)) {
          allFoundPrices.add(p);
        }
      }

      if (isTotalKeyword) {
        if (linePrices.isNotEmpty) {
          detectedTotal ??= linePrices.last;
          for (final p in linePrices) {
            candidateScores[p] = (candidateScores[p] ?? 0) + 100;
          }
        } else {
          // Altındaki 1-4 satıra bak (sütun ayrımı durumu)
          for (int j = i + 1; j <= i + 4 && j < cleanedLines.length; j++) {
            final nextLine = cleanedLines[j];
            final nextUpper = _normalizeTurkishForReceiptOcr(nextLine);
            if (!nextUpper.contains('KDV') && !nextUpper.contains('TARİH') && !nextUpper.contains('SAAT') && !nextUpper.contains('FİŞ NO')) {
              final nextPrices = extractPricesFromReceiptLine(nextLine);
              if (nextPrices.isNotEmpty) {
                detectedTotal ??= nextPrices.last;
                for (final p in nextPrices) {
                  candidateScores[p] = (candidateScores[p] ?? 0) + 80;
                }
                break;
              }
            }
          }
        }
      }
    }

    // Çok satırlı Regex ile "TOPLAM ... *427,42" kalıbı
    if (detectedTotal == null) {
      final multiLineRegex = RegExp(
        r'(?:GENEL\s+TOPLAM|TOPLAM|T\s*O\s*P\s*L\s*A\s*M|ÖDENECEK|ODENECEK|TOTAL)[\s\S]{0,45}?[*xX+₺TLtl\s:]*(\d{1,6}(?:[\.,\s]\d{2})?)',
        caseSensitive: false,
      );
      final multiMatch = multiLineRegex.firstMatch(rawText);
      if (multiMatch != null) {
        final parsed = parseReceiptPrice(multiMatch.group(1));
        if (parsed != null && parsed > 0.5) {
          detectedTotal = parsed;
          candidateScores[parsed] = (candidateScores[parsed] ?? 0) + 90;
        }
      }
    }

    // Fişin en altındaki fiyat
    if (detectedTotal == null && allFoundPrices.isNotEmpty) {
      detectedTotal = allFoundPrices.first;
    }

    // Adayları öncelik skoruna ve değere göre sırala
    final sortedCandidates = allFoundPrices.toList();
    sortedCandidates.sort((a, b) {
      final scoreA = candidateScores[a] ?? 0;
      final scoreB = candidateScores[b] ?? 0;
      if (scoreA != scoreB) return scoreB.compareTo(scoreA);
      return b.compareTo(a);
    });

    return ReceiptAnalysisResult(
      primaryTotal: detectedTotal,
      candidates: sortedCandidates,
      rawText: rawText,
    );
  }

  List<double> extractPricesFromReceiptLine(String line) {
    if (line.endsWith('-') || line.contains('-%') || line.contains('İNDİRİM') || line.contains('INDIRIM')) {
      return [];
    }
    // Tarihleri ve teknik birimleri temizle
    var cleaned = line.replaceAll(RegExp(r'\b\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{2,4}\b'), ' ');
    cleaned = cleaned.replaceAll(
      RegExp(r'(?<!\d)\d+(?:[\.,]\d+)?\s*(?:MAH|GHZ|MHZ|MM|CM|MT|ML|LT|GR|KG|GB|MB|A|V|W)\b', caseSensitive: false),
      ' ',
    );

    final regex = RegExp(
      r'[*xX+₺TLtl\s:]*(\d{1,3}(?:\.\d{3})+,\d{2}|\d{1,3}(?:,\d{3})+\.\d{2}|\d{1,6}[\.,]\d{2})(?!\d)|(?:\*|TL|₺)\s*(\d{1,3}(?:\.\d{3})+|\d{1,6})(?!\d)',
      caseSensitive: false,
    );
    final results = <double>[];
    for (final m in regex.allMatches(cleaned)) {
      final str = m.group(1) ?? m.group(2);
      final p = parseReceiptPrice(str);
      if (p != null && p > 0.5) {
        results.add(p);
      }
    }
    return results;
  }

  double? parseReceiptPrice(String? text) {
    if (text == null) return null;
    var clean = text
        .replaceAll(' ', '')
        .replaceAll('*', '')
        .replaceAll('₺', '')
        .replaceAll('TL', '')
        .replaceAll('tl', '')
        .trim();
    if (clean.isEmpty) return null;

    if (clean.contains(',') && clean.contains('.')) {
      // Hangisi son ayırıcı ise o ondalık (kuruş) ayırıcısıdır:
      // 1.449,00 -> nokta binlik, virgül ondalık; 1,449.00 -> virgül binlik, nokta ondalık
      final lastComma = clean.lastIndexOf(',');
      final lastDot = clean.lastIndexOf('.');
      if (lastComma > lastDot) {
        clean = clean.replaceAll('.', '').replaceAll(',', '.');
      } else {
        clean = clean.replaceAll(',', '');
      }
    } else if (clean.contains(',')) {
      final parts = clean.split(',');
      if (parts.length > 2) {
        // Örn: OCR noktayı virgül okumuşsa "1,449,00" -> "1449.00"
        final dec = parts.removeLast();
        clean = '${parts.join('')}.$dec';
      } else {
        clean = clean.replaceAll(',', '.');
      }
    } else if (RegExp(r'^\d{1,3}(?:\.\d{3})+$').hasMatch(clean)) {
      // Sadece binlik noktalı tam sayı (örn. 1.449 veya 2.859)
      clean = clean.replaceAll('.', '');
    } else {
      final dotParts = clean.split('.');
      if (dotParts.length > 2) {
        final dec = dotParts.removeLast();
        clean = '${dotParts.join('')}.$dec';
      }
    }
    return double.tryParse(clean);
  }

  String _normalizeTurkishForReceiptOcr(String text) {
    return text
        .toUpperCase()
        .replaceAll('İ', 'I')
        .replaceAll('Ş', 'S')
        .replaceAll('Ğ', 'G')
        .replaceAll('Ü', 'U')
        .replaceAll('Ö', 'O')
        .replaceAll('Ç', 'C');
  }

  /// Tanınan metni Makaton sembol kartlarına çevirir.
  List<MakatonItem> translateTextToMakaton(
    String text,
    List<MakatonItem> allItems,
  ) {
    if (text.trim().isEmpty || allItems.isEmpty) return [];

    final itemMap = {for (final item in allItems) item.id: item};
    final matchedItems = <MakatonItem>[];
    final addedIds = <String>{};

    void addItem(String id) {
      if (!addedIds.contains(id) && itemMap.containsKey(id)) {
        matchedItems.add(itemMap[id]!);
        addedIds.add(id);
      }
    }

    // Metni temizle ve kelimelere böl
    final cleanText = text
        .toLowerCase()
        .replaceAll(RegExp(r'[^\w\sğüşıöçĞÜŞİÖÇ]'), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
    final words = cleanText.split(' ');

    // 1. Doğrudan kelime ve kök eşleşmeleri
    for (final word in words) {
      if (word.isEmpty) continue;

      // Özne & Kişiler
      if (word == 'ben' || word == 'bana' || word == 'benim') addItem('ben');
      if (word == 'sen' || word == 'sana' || word == 'senin') addItem('sen');
      if (word.startsWith('anne')) addItem('anne');
      if (word.startsWith('baba')) addItem('baba');
      if (word.startsWith('kardeş')) addItem('kardes');
      if (word.startsWith('öğretmen')) addItem('ogretmen');
      if (word.startsWith('arkadaş')) addItem('arkadas');

      // İstek & Eylemler
      if (word.contains('isti') || word == 'istek') addItem('istiyorum');
      if (word.contains('istem')) addItem('istemiyorum');
      if (word == 'ver' || word.startsWith('verir') || word.startsWith('verir_misin')) addItem('ver');
      if (word == 'al' || word.startsWith('alır')) addItem('al');
      if (word.startsWith('git') || word == 'gidelim') addItem('gidelim');
      if (word.startsWith('gel') || word == 'gelir') addItem('gel');
      if (word.contains('oyun') || word.startsWith('oyna')) addItem('oyun');
      if (word.startsWith('bak')) addItem('bak');
      if (word.startsWith('sev')) addItem('seviyorum');
      if (word.startsWith('bit')) addItem('bitti');
      if (word.startsWith('yardım') || word == 'imdat') addItem('yardim');
      if (word == 'dur') addItem('dur');

      // Sosyal & Nezaket
      if (word.startsWith('lütfen')) addItem('lutfen');
      if (word.startsWith('teşekkür') || word == 'sağol') addItem('tesekkurler');
      if (word == 'evet') addItem('evet');
      if (word == 'hayır' || word == 'yok') addItem('hayir');
      if (word.startsWith('merhaba') || word == 'selam' || word.startsWith('günaydın')) addItem('merhaba');
      if (word.contains('fazla') || word == 'daha') addItem('daha_fazla');
      if (word == 'tekrar' || word == 'yine') addItem('tekrar');

      // Yiyecekler & İçecekler
      if (word.startsWith('su') || word.startsWith('iç')) addItem('su');
      if (word.startsWith('yemek') || word.startsWith('ye')) addItem('yemek');
      if (word.startsWith('süt')) addItem('sut');
      if (word.startsWith('meyve') || word == 'elma' || word == 'muz') addItem('meyve');
      if (word.startsWith('ekmek')) addItem('ekmek');
      if (word.startsWith('çikolata')) addItem('cikolata');

      // Duygular
      if (word.startsWith('mutlu') || word.startsWith('sevin')) addItem('mutlu');
      if (word.startsWith('üzg') || word.startsWith('ağla')) addItem('uzgun');
      if (word.startsWith('kızg') || word.startsWith('sinir')) addItem('kizgin');
      if (word.startsWith('kork')) addItem('korkuyorum');
      if (word.startsWith('yorg') || word == 'uykucu') addItem('yorgun');
      if (word.startsWith('şaşk')) addItem('saskin');

      // Aktiviteler & Mekanlar & Eğitim
      if (word.startsWith('müzik') || word.startsWith('şarkı')) addItem('muzik');
      if (word.startsWith('kitap') || word.startsWith('oku') || word.startsWith('dergi') || word.startsWith('makale') || word.startsWith('yazı') || word.startsWith('araştırma')) addItem('kitap');
      if (word.startsWith('park') || word.startsWith('bahçe')) addItem('park');
      if (word.startsWith('çizim') || word.startsWith('boya') || word.startsWith('resim')) addItem('cizim');
      if (word.startsWith('dans')) addItem('dans');
      if (word.startsWith('ev')) addItem('ev');
      if (word.startsWith('okul') || word == 'sınıf' || word.startsWith('eğitim') || word.startsWith('öğrenci') || word.startsWith('ders')) addItem('okul');
      if (word.startsWith('hastane') || word.startsWith('doktor') || word.startsWith('aşı')) addItem('hastane');
      if (word.startsWith('market') || word.startsWith('bakkal')) addItem('market');

      // İhtiyaçlar
      if (word.startsWith('tuvalet') || word == 'wc' || word == 'çiş' || word == 'kaka') addItem('tuvalet');
      if (word.startsWith('uyku') || word.startsWith('uyu') || word == 'yatak') addItem('uyku');
      if (word.startsWith('banyo') || word.startsWith('yıkan') || word == 'duş') addItem('banyo');
      if (word.startsWith('kıyafet') || word.startsWith('üst')) addItem('kiyafet');

      // Acil
      if (word.startsWith('ağrı') || word.startsWith('acı')) addItem('agri');
      if (word.startsWith('hasta') || word.contains('iyi değil')) addItem('iyi_degilim');

      // ─── 2. İngilizce Eşleşmeler (English to Makaton) ───────
      if (word == 'i' || word == 'me' || word == 'my') addItem('ben');
      if (word == 'you' || word == 'your') addItem('sen');
      if (word.startsWith('mom') || word.startsWith('mother')) addItem('anne');
      if (word.startsWith('dad') || word.startsWith('father')) addItem('baba');
      if (word.startsWith('brother') || word.startsWith('sister')) addItem('kardes');
      if (word.startsWith('teacher')) addItem('ogretmen');
      if (word.startsWith('friend')) addItem('arkadas');
      if (word.startsWith('want') || word.startsWith('wish')) addItem('istiyorum');
      if (word == 'give') addItem('ver');
      if (word == 'take') addItem('al');
      if (word == 'go' || word.startsWith('going')) addItem('gidelim');
      if (word == 'come') addItem('gel');
      if (word.startsWith('play') || word == 'game') addItem('oyun');
      if (word == 'see' || word == 'look') addItem('bak');
      if (word.startsWith('love') || word == 'like') addItem('seviyorum');
      if (word.startsWith('finish') || word == 'done') addItem('bitti');
      if (word.startsWith('help')) addItem('yardim');
      if (word == 'stop') addItem('dur');
      if (word.startsWith('please')) addItem('lutfen');
      if (word.startsWith('thank')) addItem('tesekkurler');
      if (word == 'yes') addItem('evet');
      if (word == 'no') addItem('hayir');
      if (word == 'hello' || word == 'hi') addItem('merhaba');
      if (word == 'more') addItem('daha_fazla');
      if (word.startsWith('water') || word.startsWith('drink')) addItem('su');
      if (word.startsWith('food') || word.startsWith('eat')) addItem('yemek');
      if (word == 'milk') addItem('sut');
      if (word.startsWith('fruit') || word.startsWith('apple')) addItem('meyve');
      if (word == 'bread') addItem('ekmek');
      if (word.startsWith('chocolate')) addItem('cikolata');
      if (word.startsWith('happy')) addItem('mutlu');
      if (word.startsWith('sad')) addItem('uzgun');
      if (word.startsWith('angry')) addItem('kizgin');
      if (word.startsWith('scare') || word.startsWith('fear')) addItem('korkuyorum');
      if (word.startsWith('tired')) addItem('yorgun');
      if (word.startsWith('music') || word == 'song') addItem('muzik');
      if (word.startsWith('book') || word.startsWith('read') || word.startsWith('journal') || word.startsWith('article')) addItem('kitap');
      if (word.startsWith('park') || word == 'garden') addItem('park');
      if (word.startsWith('draw') || word.startsWith('paint')) addItem('cizim');
      if (word.startsWith('dance')) addItem('dans');
      if (word == 'home' || word == 'house') addItem('ev');
      if (word.startsWith('school') || word == 'class' || word.startsWith('educat')) addItem('okul');
      if (word.startsWith('hospital') || word.startsWith('doctor')) addItem('hastane');
      if (word == 'market' || word == 'shop' || word == 'store') addItem('market');
      if (word.startsWith('toilet') || word == 'restroom' || word == 'wc') addItem('tuvalet');
      if (word.startsWith('sleep') || word == 'bed') addItem('uyku');
      if (word.startsWith('bath') || word.startsWith('shower')) addItem('banyo');
      if (word.startsWith('cloth')) addItem('kiyafet');
      if (word.startsWith('pain') || word.startsWith('hurt')) addItem('agri');
      if (word == 'sick' || word == 'ill') addItem('iyi_degilim');
    }

    // Hiçbir sembol eşleşmezse, metin içinde istek varsa 'istiyorum' veya 'ben' öner
    if (matchedItems.isEmpty && text.trim().isNotEmpty) {
      if (itemMap.containsKey('ben')) matchedItems.add(itemMap['ben']!);
      if (itemMap.containsKey('istiyorum')) matchedItems.add(itemMap['istiyorum']!);
    }

    return matchedItems;
  }

  /// Metnin ağırlıklı olarak İngilizce veya yabancı dilde olup olmadığını tespit eder.
  bool isLikelyEnglish(String text) {
    if (text.trim().isEmpty) return false;
    final lower = text.toLowerCase();
    final englishWords = {
      'the', 'and', 'is', 'in', 'it', 'you', 'that', 'he', 'was', 'for',
      'on', 'are', 'as', 'with', 'his', 'they', 'at', 'be', 'this', 'have',
      'from', 'or', 'one', 'had', 'by', 'word', 'but', 'not', 'what', 'all',
      'were', 'we', 'when', 'your', 'can', 'said', 'there', 'use', 'an',
      'each', 'which', 'she', 'do', 'how', 'their', 'if', 'will', 'up',
      'about', 'out', 'many', 'then', 'them', 'these', 'so', 'some', 'her',
      'would', 'make', 'like', 'him', 'into', 'time', 'has', 'look', 'two',
      'more', 'write', 'go', 'see', 'number', 'no', 'way', 'could', 'people',
      'water', 'please', 'food', 'want', 'school', 'park', 'journal', 'education',
      'articles', 'research', 'international', 'published', 'review', 'book', 'read',
      'survey', 'requirements', 'colleges', 'universities', 'teacher', 'teachers',
      'system', 'challenge', 'solutions', 'prospective', 'anxiety', 'writing',
      'selection', 'recruitment', 'evaluating', 'language', 'program', 'arguments',
      'case', 'study', 'students', 'reasons', 'classes', 'sciences', 'views', 'world'
    };

    final words = lower.replaceAll(RegExp(r'[^\w\s]'), ' ').split(RegExp(r'\s+'));
    int engCount = 0;
    for (final w in words) {
      if (englishWords.contains(w)) engCount++;
    }
    return engCount >= 2 || (words.length <= 4 && engCount >= 1);
  }

  /// İngilizce metni otomatik olarak Türkçe doğal dile çevirir (Google Translate / MyMemory).
  Future<String> translateToTurkish(String text) async {
    if (text.trim().isEmpty) return '';

    // Çok satırlı veya uzun metinleri (örn: kaynakça, makale) paragraflara bölerek çevir
    final lines = text.split('\n').map((l) => l.trim()).where((l) => l.isNotEmpty).toList();
    if (lines.length > 1 && text.length > 200) {
      final translatedLines = <String>[];
      for (final line in lines) {
        if (line.isEmpty) continue;
        final translated = await _translateSingleChunk(line);
        translatedLines.add(translated);
      }
      if (translatedLines.isNotEmpty) {
        return translatedLines.join('\n\n');
      }
    }

    return await _translateSingleChunk(text);
  }

  Future<String> _translateSingleChunk(String chunk) async {
    if (chunk.trim().isEmpty) return '';
    final query = chunk.length > 500 ? chunk.substring(0, 500) : chunk;

    // 1. Öncelikli: MyMemory Çeviri Motoru (CORS Destekli & Hızlı & Ücretsiz)
    try {
      final uri = Uri.parse(
        'https://api.mymemory.translated.net/get?q=${Uri.encodeComponent(query)}&langpair=en|tr',
      );
      final res = await http.get(uri).timeout(const Duration(milliseconds: 1200));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body) as Map<String, dynamic>;
        final responseData = data['responseData'] as Map<String, dynamic>?;
        final translated = responseData?['translatedText'] as String?;
        if (translated != null &&
            translated.trim().isNotEmpty &&
            !translated.contains('MYMEMORY WARNING')) {
          return _cleanHtmlEntities(translated.trim());
        }
      }
    } catch (e) {
      debugPrint('MyMemory çeviri denemesi: $e');
    }

    // 2. Yedek: Google Translate GTX Motoru
    try {
      final gtxUri = Uri.parse(
        'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=tr&dt=t&q=${Uri.encodeComponent(query)}',
      );
      final res = await http.get(
        gtxUri,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': '*/*',
        },
      ).timeout(const Duration(seconds: 3));

      if (res.statusCode == 200) {
        final dynamic parsed = jsonDecode(res.body);
        if (parsed is List && parsed.isNotEmpty && parsed[0] is List) {
          final segments = parsed[0] as List;
          final buffer = StringBuffer();
          for (final seg in segments) {
            if (seg is List && seg.isNotEmpty && seg[0] != null) {
              buffer.write(seg[0].toString());
            }
          }
          final translated = _cleanHtmlEntities(buffer.toString().trim());
          if (translated.isNotEmpty) {
            return translated;
          }
        }
      }
    } catch (e) {
      debugPrint('Google Translate GTX denemesi: $e');
    }

    // 3. Çevrimdışı / Sözlük tabanlı yedek çeviri (İnternetsiz ortam garantisi)
    return _offlineFallbackTranslation(chunk);
  }

  String _cleanHtmlEntities(String text) {
    return text
        .replaceAll('&quot;', '"')
        .replaceAll('&#39;', "'")
        .replaceAll('&apos;', "'")
        .replaceAll('&amp;', '&')
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>')
        .replaceAll('&ccedil;', 'ç')
        .replaceAll('&Ccedil;', 'Ç')
        .replaceAll('&ouml;', 'ö')
        .replaceAll('&Ouml;', 'Ö')
        .replaceAll('&uuml;', 'ü')
        .replaceAll('&Uuml;', 'Ü')
        .replaceAll('&sect;', '§');
  }

  String _offlineFallbackTranslation(String text) {
    final lower = text.toLowerCase().trim();

    // Özel Şablonlar & Akademik / Kitap Metinleri
    if (lower.contains('journal') && lower.contains('education')) {
      return 'Türkiye Eğitim Dergisi. Üç ayda bir yayımlanan uluslararası hakemli akademik dergi.';
    }
    if (lower.contains('peer-reviewed') || lower.contains('peer reviewed')) {
      return 'Uluslararası hakemli akademik dergi ve araştırma yayını.';
    }
    if (lower.contains('water') && (lower.contains('want') || lower.contains('please'))) {
      return 'Lütfen bana su verir misiniz, su istiyorum.';
    }
    if (lower.contains('food') || lower.contains('eat')) {
      return 'Yemek yemek istiyorum lütfen.';
    }
    if (lower.contains('help') && (lower.contains('me') || lower.contains('please'))) {
      return 'Lütfen bana yardım edebilir misiniz?';
    }
    if (lower.contains('school') && lower.contains('book')) {
      return 'Okulda kitabımızı okuyoruz ve öğreniyoruz.';
    }
    if (lower.contains('toilet') || lower.contains('restroom') || lower.contains('bathroom')) {
      return 'Tuvalete gitmem gerekiyor.';
    }
    if (lower.contains('park') || lower.contains('play')) {
      return 'Parkta oyun oynamak istiyorum.';
    }
    if (lower.contains('welcome')) {
      return 'Hoş geldiniz! Lütfen dikkatlice okuyunuz.';
    }

    // Kelime kelime akıllı çevrimdışı sözlük eşlemesi
    final wordMap = <String, String>{
      'hello': 'merhaba',
      'hi': 'selam',
      'teacher': 'öğretmen',
      'student': 'öğrenci',
      'school': 'okul',
      'book': 'kitap',
      'read': 'oku',
      'write': 'yaz',
      'learn': 'öğren',
      'water': 'su',
      'food': 'yemek',
      'eat': 'ye',
      'drink': 'iç',
      'please': 'lütfen',
      'thank': 'teşekkürler',
      'thanks': 'teşekkürler',
      'help': 'yardım',
      'me': 'bana',
      'i': 'ben',
      'you': 'sen',
      'we': 'biz',
      'want': 'istiyorum',
      'need': 'ihtiyacım var',
      'play': 'oyna',
      'game': 'oyun',
      'park': 'park',
      'stop': 'dur',
      'go': 'git',
      'come': 'gel',
      'look': 'bak',
      'see': 'gör',
      'happy': 'mutlu',
      'sad': 'üzgün',
      'angry': 'kızgın',
      'tired': 'yorgun',
      'mother': 'anne',
      'mom': 'anne',
      'father': 'baba',
      'dad': 'baba',
      'brother': 'kardeş',
      'sister': 'kardeş',
      'friend': 'arkadaş',
      'yes': 'evet',
      'no': 'hayır',
      'good': 'iyi',
      'bad': 'kötü',
      'big': 'büyük',
      'small': 'küçük',
      'journal': 'dergi',
      'education': 'eğitim',
      'international': 'uluslararası',
      'article': 'makale',
      'volume': 'cilt',
      'issue': 'sayı',
      'published': 'yayımlandı',
    };

    final words = lower.replaceAll(RegExp(r'[^\w\s]'), ' ').split(RegExp(r'\s+'));
    final translatedWords = <String>[];
    for (final w in words) {
      if (w.isEmpty) continue;
      if (wordMap.containsKey(w)) {
        translatedWords.add(wordMap[w]!);
      }
    }

    if (translatedWords.isNotEmpty) {
      final joined = translatedWords.join(' ');
      return '${joined[0].toUpperCase()}${joined.substring(1)}.';
    }

    return text;
  }

  /// Karmaşık metni özel eğitim için sadeleştirir (Çocuk Dili).
  String simplifyText(String rawText) {
    if (rawText.trim().isEmpty) return '';

    final lower = rawText.toLowerCase();

    if (lower.contains('tuvalet') || lower.contains('wc')) {
      return 'Burası tuvalet. İhtiyacın varsa gidebilirsin.';
    }
    if (lower.contains('park') || lower.contains('oyun')) {
      return 'Burada park ve oyun alanı var. Eğlenebilirsin.';
    }
    if (lower.contains('doktor') || lower.contains('hastane') || lower.contains('sağlık')) {
      return 'Doktor kontrolü. Güvendesin, her şey yolunda.';
    }
    if (lower.contains('okul') || lower.contains('sınıf') || lower.contains('ders') || lower.contains('eğitim') || lower.contains('dergi')) {
      return 'Okul ve ders saati. Arkadaşlarımızla kitap okuyup öğreniyoruz.';
    }
    if (lower.contains('yemek') || lower.contains('menü') || lower.contains('kafe') || lower.contains('yiyecek')) {
      return 'Yemek ve içecek zamanı. Ne istersen seçebilirsin.';
    }
    if (lower.contains('su') || lower.contains('içecek')) {
      return 'Su içme zamanı. Sağlığımız için çok önemli.';
    }
    if (lower.contains('dur') || lower.contains('tehlike') || lower.contains('yasak')) {
      return 'Dikkatli ol ve dur. Ailenin elini tut.';
    }

    // Genel sadeleştirme
    final sentences = rawText.split(RegExp(r'[.!?\n]')).where((s) => s.trim().isNotEmpty).toList();
    if (sentences.isNotEmpty) {
      return sentences.first.trim();
    }
    return rawText.trim();
  }

  /// Kamera olmadan test ve deneme yapılabilecek hazır senaryolar.
  List<OcrDemoScenario> getDemoScenarios() {
    return const [
      OcrDemoScenario(
        title: 'İngilizce Dergi / Kitap (EN ➔ TR)',
        emoji: '🇬🇧',
        subtitle: 'Fotoğraftaki İngilizce yazıyı Türkçeye çevirir',
        sampleText: 'Turkish Journal of Education. An international peer-reviewed journal. Please read your book and learn at school.',
      ),
      OcrDemoScenario(
        title: 'İngilizce İstek & İletişim (EN ➔ TR)',
        emoji: '🗣️',
        subtitle: 'İngilizce konuşmaları Türkçe AAC kartlarına döker',
        sampleText: 'Hello teacher! I want water and food please. Can you help me?',
      ),
      OcrDemoScenario(
        title: 'Park Tabelası',
        emoji: '🏞️',
        subtitle: 'Çocuk parkı giriş levhası',
        sampleText: 'Parka Hoş Geldiniz! Lütfen birlikte oyun oynayalım, temiz tutalım.',
      ),
      OcrDemoScenario(
        title: 'Market Listesi / Fiş',
        emoji: '🛒',
        subtitle: 'Gıda ve atıştırmalık listesi',
        sampleText: 'Ekmek, taze süt, elma meyve ve çikolata aldık. Teşekkür ederiz.',
      ),
      OcrDemoScenario(
        title: 'Okul Panosu',
        emoji: '🏫',
        subtitle: 'Öğretmen sınıf yönergesi',
        sampleText: 'Sevgili öğrenciler, okulda kitap okuyoruz ve müzik dinliyoruz.',
      ),
      OcrDemoScenario(
        title: 'Sağlık / Doktor Notu',
        emoji: '🏥',
        subtitle: 'Hastanede doktor tavsiyesi',
        sampleText: 'Geçmiş olsun! Bol su için, dinlenin ve uyku uyuyun.',
      ),
      OcrDemoScenario(
        title: 'Restoran / İçecek',
        emoji: '🥤',
        subtitle: 'Masa sipariş notu',
        sampleText: 'Ben soğuk su ve sıcak yemek istiyorum lütfen.',
      ),
    ];
  }
}
