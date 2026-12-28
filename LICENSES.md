# Third-party licenses (direct dependencies)

| Package                                                                                       | License                         |
| --------------------------------------------------------------------------------------------- | ------------------------------- |
| React, React DOM, React Router DOM                                                            | MIT                             |
| Zustand, idb, Lucide React                                                                    | MIT                             |
| Vite, @vitejs/plugin-react, vite-plugin-pwa                                                   | MIT                             |
| Tailwind CSS, PostCSS, Autoprefixer                                                           | MIT                             |
| pdfjs-dist, TypeScript, Playwright                                                            | Apache-2.0                      |
| pdf-lib, Vitest, fake-indexeddb                                                               | MIT                             |
| ESLint, @eslint/js, typescript-eslint, eslint-plugin-react-hooks, eslint-plugin-react-refresh | MIT                             |
| Prettier, Testing Library, jsdom, @types/react, @types/react-dom                              | MIT                             |
| DM Sans, Manrope via @fontsource                                                              | SIL Open Font License 1.1 (OFL) |
| OpenDesk app icon                                                                             | Original OpenDesk work, MIT     |

Packages in the lockfile can include transitive dependencies; their license texts remain in installed packages. Review dependency licenses when adding new phases.

Fixture generator only: `pypdf` (BSD-3-Clause) and `reportlab` (BSD-style). Generated fixture content is original OpenDesk work under MIT.

PDF security and stream optimization use `@arshad-shah/qpdf-wasm` 0.1.0 (MIT wrapper, qpdf Apache-2.0). Its distribution includes zlib and libjpeg-turbo under their permissive notices. This software is based in part on the work of the Independent JPEG Group. The build copies the wrapper license and complete bundled notices into `qpdf-LICENSE.txt` and `qpdf-THIRD_PARTY_LICENSES.txt` beside the app.

## OCR additions

| Dependency                                                        | Version                        | License                                                             | Use                                                                                                                   |
| ----------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [Tesseract.js](https://github.com/naptha/tesseract.js)            | 7.0.0                          | Apache-2.0                                                          | Local recognition workers                                                                                             |
| [Tesseract.js-core](https://github.com/naptha/tesseract.js-core)  | transitive, pinned in lockfile | Apache-2.0                                                          | Bundled Tesseract/Leptonica WASM core; see its included LICENSE                                                       |
| [@tesseract.js-data packages](https://github.com/naptha/tessdata) | 1.0.0                          | MIT package distribution; Apache-2.0 upstream Tesseract traineddata | eng, tam, hin, spa, fra, deu, por, ita, nld, rus, ukr, ara, heb, ben, tel, kan, mal, mar, guj, chi_sim, jpn, kor, osd |
| [docx](https://github.com/dolanmiu/docx)                          | 9.16.2                         | MIT                                                                 | Editable OCR text exports                                                                                             |

Core and engine license files ship alongside the generated assets. OCR's invisible PDF glyph definitions and synthetic test image text are original OpenDesk code/content under this repository's MIT license. No external font assets are required for the invisible Unicode layer. Model binaries are retrieved only from the same origin as the application; no third-party OCR service is used.

## Writer additions

| Dependency                                               | Version                                  | License                                      | Use                                                                  |
| -------------------------------------------------------- | ---------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------- |
| TipTap core, React, PM, StarterKit and listed extensions | 3.35.2                                   | MIT                                          | Rich document editing, tables and image resizing; no paid extensions |
| ProseMirror packages (via TipTap)                        | Locked transitive versions               | MIT                                          | Document model, transactions and editing history                     |
| mammoth                                                  | 1.13.1                                   | BSD-2-Clause                                 | Local DOCX import worker                                             |
| DOMPurify                                                | 3.5.1                                    | Apache-2.0 OR MPL-2.0; used under Apache-2.0 | Sanitized HTML imports and paste                                     |
| html2canvas                                              | 1.4.1                                    | MIT                                          | Local print/PDF page rendering                                       |
| fflate                                                   | Locked version, existing docx dependency | MIT                                          | DOCX archive inspection and regression tests                         |

Writer reuses `docx`, `pdf-lib`, the existing OFL fonts and OCR's Unicode PDF text layer. Its eleven starter templates are original MIT-licensed OpenDesk content. System font choices depend on fonts installed on the device and do not bundle proprietary fonts. No remote font or document service is used.

## Converter additions

| Dependency                         | Version                                         | License    | Use                                                                 |
| ---------------------------------- | ----------------------------------------------- | ---------- | ------------------------------------------------------------------- |
| SheetJS Community Edition (`xlsx`) | 0.20.3, official CDN tarball pinned in lockfile | Apache-2.0 | Local spreadsheet parsing/writing and output round-trip checks      |
| marked                             | 18.4.1                                          | MIT        | Markdown parsing; output is sanitized with existing DOMPurify       |
| UTIF.js                            | 3.1.0                                           | MIT        | Local TIFF decoding                                                 |
| @types/utif                        | 3.0.6                                           | MIT        | Development-only type declarations                                  |
| fflate                             | 0.8.4                                           | MIT        | Existing dependency promoted to direct use for bounded ZIP handling |

SheetJS is bundled into the application; the CDN is used only during package installation, never for user file processing. Converter reuses Writer's mammoth, docx and html2canvas, pdf.js/pdf-lib, DOMPurify and existing fonts. Presentation/ODT/RTF/JSON/XML adapters and synthetic fixtures are original OpenDesk work under MIT. The supported adapters are deliberately bounded; no external conversion service is used.

## Sheets additions

| Dependency           | Version         | License      | Use                                            |
| -------------------- | --------------- | ------------ | ---------------------------------------------- |
| @xmldom/xmldom       | 0.8.15          | MIT          | Local parsing of bounded XLSX rule fragments   |
| fast-formula-parser  | 1.0.19          | MIT          | Local formula parser and calculation functions |
| @formulajs/formulajs | 4.6.1           | MIT          | Additional spreadsheet functions               |
| ECharts              | 6.1.0           | Apache-2.0   | Local chart rendering                          |
| chevrotain           | 7.1.2           | Apache-2.0   | Parser dependency                              |
| regexp-to-ast        | 0.5.0           | MIT          | Parser dependency                              |
| jstat                | 1.9.6           | MIT          | Statistical functions                          |
| bessel               | 1.0.2           | Apache-2.0   | Mathematical functions                         |
| bahttext             | 1.1.0           | MIT          | Text function                                  |
| zrender              | 6.1.0           | BSD-3-Clause | Chart rendering                                |
| tslib                | Locked versions | 0BSD         | Runtime helpers                                |

Sheets reuses SheetJS CE, fflate, pdf-lib and the existing Writer font/PDF stack. Its eight templates are original MIT-licensed content. Formula engines and charts are bundled locally; no remote calculation service is used. HyperFormula is not included because its GPL/commercial license does not meet this project's permissive-only policy.

## Slides additions

- PptxGenJS 4.0.1 — MIT; locally bundled editable PPTX generation.
- JSZip 3.10.2 — used under its MIT option; existing dependency reused by PptxGenJS.
- image-size 1.2.1 — MIT; PptxGenJS image metadata dependency.

Slides reuses html2canvas (MIT), pdf-lib (MIT), fflate (MIT) and OpenDesk's Unicode text-layer code. Starter decks and themes are original MIT-licensed OpenDesk work. No external export service or font download is required.

`fixtures/slide-tone.wav` and `fixtures/slide-video.mp4` are original synthetic MIT-licensed OpenDesk test content. The regeneration script uses system ffmpeg only as a development tool; it is not an application dependency or browser asset.

`fixtures/slides-captions.vtt` is original MIT-licensed OpenDesk test text. Presenter ink and caption handling introduce no external dependencies or services.

### Slides workspace references

The media importer uses the existing fflate and PptxGenJS dependencies. The [PptxGenJS source](https://github.com/gitbrent/PptxGenJS/tree/v4.0.1/src) informed the handling of PowerPoint media relationships. Ribbon keyboard navigation follows the [W3C tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/). The gallery artwork and example text are original MIT-licensed OpenDesk content. No new runtime dependencies were added for this update.

The OpenDocument presentation writer and slideshow timing adapters are original MIT-licensed OpenDesk code. Both reuse fflate (MIT), with PptxGenJS (MIT) generating the base PPTX package. [OpenDocument 1.3](https://docs.oasis-open.org/office/OpenDocument/v1.3/os/part3-schema/OpenDocument-v1.3-os-part3-schema.html) and [PresentationML transition documentation](https://learn.microsoft.com/en-us/office/open-xml/presentation/how-to-add-transitions-between-slides-in-a-presentation) informed the format mappings. LibreOffice was used for independent file verification and is not bundled.

### Slides literal search

[escape-string-regexp 4.0.0](https://github.com/sindresorhus/escape-string-regexp/tree/v4.0.0) is reused from the lockfile for literal search. No external service is involved.

MIT License

Copyright (c) Sindre Sorhus <sindresorhus@gmail.com> (https://sindresorhus.com)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### Slides movie export

- [mp4-muxer 5.2.2](https://github.com/Vanilagy/mp4-muxer) packages WebCodecs frames locally. The MIT release is pinned. Upstream has deprecated it in favor of a successor with different license terms. Keep the adapter isolated when updating. Type declarations from @types/dom-webcodecs and @types/wicg-file-system-access are MIT.
- [gifenc 1.0.3](https://github.com/mattdesl/gifenc) provides GIF palettes, indexing and encoding under MIT. Its quantizer credits Mark Tyler and Dmitry Groshev (2004–2019) and Miller Cy Chan (2018–2021). See upstream for acknowledgments of PnnQuant.js, gif-codec and Gif.js.
- Codecs come from the user's browser. FFmpeg and FFprobe used for local verification are not shipped.

#### mp4-muxer

MIT License

Copyright (c) 2023 Vanilagy

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

#### gifenc

The MIT License (MIT)
Copyright (c) 2017 Matt DesLauriers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
OR OTHER DEALINGS IN THE SOFTWARE.

## PDF certificate processing

PKI.js and ASN1.js run locally. The following notices cover these packages and their supporting libraries.

### pkijs 3.4.3 (BSD-3-Clause)

```text
Copyright (c) 2014, GlobalSign
Copyright (c) 2015-2019, Peculiar Ventures
All rights reserved.

Author 2014-2019, Yury Strozhevsky

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice, this
  list of conditions and the following disclaimer in the documentation and/or
  other materials provided with the distribution.

* Neither the name of the {organization} nor the names of its
  contributors may be used to endorse or promote products derived from
  this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### asn1js 3.1.0 (BSD-3-Clause)

```text
Copyright (c) 2014, GMO GlobalSign
Copyright (c) 2015-2022, Peculiar Ventures
All rights reserved.

Author 2014-2019, Yury Strozhevsky

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice, this
  list of conditions and the following disclaimer in the documentation and/or
  other materials provided with the distribution.

* Neither the name of the copyright holder nor the names of its
  contributors may be used to endorse or promote products derived from
  this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### bytestreamjs 2.0.1 (BSD-3-Clause)

```text
Copyright (c) 2016-2022, Peculiar Ventures
All rights reserved.

Author 2016-2019, Yury Strozhevsky

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice, this
  list of conditions and the following disclaimer in the documentation and/or
  other materials provided with the distribution.

* Neither the name of the {organization} nor the names of its
  contributors may be used to endorse or promote products derived from
  this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### pvutils 1.2.0 (MIT)

```text
MIT License

Copyright (c) 2016-2019, Peculiar Ventures
All rights reserved.

Author 2016-2019, Yury Strozhevsky

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### pvtsutils 1.3.6 (MIT)

```text
MIT License

Copyright (c) 2017-2024 Peculiar Ventures, LLC

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### @noble/hashes 1.8.0 (MIT)

```text
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### tslib 2.9.1 (0BSD)

```text
Copyright (c) Microsoft Corporation.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
```

## Writer equations

KaTeX 0.19.1 (MIT) renders expressions locally with bundled styles and fonts. Its command-line dependency Commander 15.1.0 (MIT) is not used to execute user code. Text change comparisons reuse ProseMirror Changeset (MIT) through the existing TipTap PM package.

### katex

```text
The MIT License (MIT)

Copyright (c) 2013-2020 Khan Academy and other contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```

### katex/node_modules/commander

```text
(The MIT License)

Copyright (c) 2011 TJ Holowaychuk <tj@vision-media.ca>

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
'Software'), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

```

### prosemirror-changeset

```text
Copyright (C) 2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

```
