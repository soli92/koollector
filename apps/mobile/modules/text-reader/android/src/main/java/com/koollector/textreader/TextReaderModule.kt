package com.koollector.textreader

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Legge il testo di una foto sul telefono: la foto non viene inviata a nessuno. */
class TextReaderModule : Module() {
  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  override fun definition() = ModuleDefinition {
    Name("TextReader")

    AsyncFunction("readLines") { uri: String, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      recognizer.process(InputImage.fromFilePath(context, Uri.parse(uri)))
        .addOnSuccessListener { text ->
          promise.resolve(
            text.textBlocks.flatMap { it.lines }.map {
              mapOf("text" to it.text, "top" to (it.boundingBox?.top ?: 0))
            }
          )
        }
        .addOnFailureListener { promise.reject("ERR_TEXT_READER", it.message, it) }
    }
  }
}
