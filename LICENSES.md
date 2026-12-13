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
