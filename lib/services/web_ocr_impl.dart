import 'dart:js_interop';
import 'dart:js_interop_unsafe';
import 'package:flutter/foundation.dart';

@JS('ocrRecognizeImage')
external JSPromise<JSString>? _ocrRecognizeImage(JSString url);

@JS('ocrRecognizeStructured')
external JSPromise<JSString>? _ocrRecognizeStructured(JSString url);

/// Web (Tarayıcı / Chrome) üzerinde Tesseract.js motoruyla çalışan OCR fonksiyonu.
Future<String> recognizeWebText(String imagePath) async {
  if (imagePath.isEmpty) return '';

  try {
    if (!globalContext.has('ocrRecognizeImage')) {
      debugPrint('Web OCR: ocrRecognizeImage tanımlı değil.');
      return '';
    }
    debugPrint('Web OCR Tesseract başlatılıyor: $imagePath');
    final promise = _ocrRecognizeImage(imagePath.toJS);
    if (promise == null) {
      debugPrint('Web OCR: ocrRecognizeImage fonksiyonu henüz yüklenmedi.');
      return '';
    }
    final jsString = await promise.toDart;
    final text = jsString.toDart.trim();
    debugPrint('Web OCR Tesseract başarıyla tamamlandı: ${text.length} karakter.');
    return text;
  } catch (e) {
    debugPrint('Web OCR hatası: $e');
    return '';
  }
}

/// Web'de 2 geçişli ön-işleme (kontrast + kırmızı kanal) ve satır bbox bilgisi döndüren yapısal OCR.
Future<String> recognizeWebStructuredJson(String imagePath) async {
  if (imagePath.isEmpty) return '';

  try {
    if (!globalContext.has('ocrRecognizeStructured')) {
      debugPrint('Web OCR: ocrRecognizeStructured tanımlı değil, ocrRecognizeImage fallback kullanılacak.');
      return '';
    }
    final promise = _ocrRecognizeStructured(imagePath.toJS);
    if (promise == null) {
      return '';
    }
    final jsString = await promise.toDart;
    return jsString.toDart.trim();
  } catch (e) {
    debugPrint('Web Structured OCR hatası: $e');
    return '';
  }
}
