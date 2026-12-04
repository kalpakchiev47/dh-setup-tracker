# Third-party components

The calendar image reader runs locally in the browser with the following bundled components:

- [Tesseract.js 7.0.0](https://github.com/naptha/tesseract.js), Apache License 2.0. Browser and worker bundles are distributed as `ocr-main.js` and `ocr-worker.js`. Their bundled dependency notices are in [tesseract.min.js.LICENSE.txt](tesseract.min.js.LICENSE.txt) and [worker.min.js.LICENSE.txt](worker.min.js.LICENSE.txt).
- [Tesseract.js-core 6.1.2](https://github.com/naptha/tesseract.js-core), Apache License 2.0. The portable LSTM WebAssembly bundle is distributed as `ocr-core.wasm.js`.
- [Tesseract fast language models](https://github.com/tesseract-ocr/tessdata_fast), Apache License 2.0. The bundled Bulgarian and English models come from the [Project Naptha 4.0.0 fast distribution](https://tessdata.projectnaptha.com/4.0.0_fast/).

See the [Apache License 2.0](Apache-2.0.txt). Upstream binaries and language models are distributed unmodified.

The Custom Bike Shop logo and wordmark are supplied by the project owner.
