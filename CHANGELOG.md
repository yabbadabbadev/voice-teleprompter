# Changelog

## [0.5.0](https://github.com/yabbadabbadev/voice-teleprompter/compare/v0.4.0...v0.5.0) (2027-01-02)


### Features

* **ui:** [Slice 2] add TimelineRail, always-visible HUD clock, and inline cues ([#51](https://github.com/yabbadabbadev/voice-teleprompter/issues/51)) ([c2c739c](https://github.com/yabbadabbadev/voice-teleprompter/commit/c2c739c81290117ee3c43895b998b21f161d70d4))

## [0.4.0](https://github.com/yabbadabbadev/voice-teleprompter/compare/v0.3.0...v0.4.0) (2027-01-02)


### Features

* **core:** parse annotated markdown timeline and add pacing helpers ([#50](https://github.com/yabbadabbadev/voice-teleprompter/issues/50)) ([5901977](https://github.com/yabbadabbadev/voice-teleprompter/commit/5901977b6f9827e58d8a8963834245328281b803))

## [0.3.0](https://github.com/yabbadabbadev/voice-teleprompter/compare/v0.2.0...v0.3.0) (2026-12-22)


### Features

* distinguish upcoming word from just-recognized word ([#34](https://github.com/yabbadabbadev/voice-teleprompter/issues/34)) ([78b50f8](https://github.com/yabbadabbadev/voice-teleprompter/commit/78b50f8b5d3afc6c537bf108fd91927d79d2b7f8))

## [0.2.0](https://github.com/yabbadabbadev/voice-teleprompter/compare/v0.1.0...v0.2.0) (2026-12-20)


### Features

* **a11y:** make editor and prompter responsive and accessible per modern web guidance ([854c3b9](https://github.com/yabbadabbadev/voice-teleprompter/commit/854c3b980c863bc351b047c0da57ace973f39570))
* **a11y:** make editor and prompter responsive and accessible per modern web guidance ([2876e1d](https://github.com/yabbadabbadev/voice-teleprompter/commit/2876e1d58c75400ae9743e391df25437484d8e01))
* add localStorage persistence and plain-text EditorView ([9103075](https://github.com/yabbadabbadev/voice-teleprompter/commit/9103075248b584359360e4eb3f156446ce6d7074))
* add pluggable WebSpeechProvider with auto-reconnect and error handling ([bc104d7](https://github.com/yabbadabbadev/voice-teleprompter/commit/bc104d7588d9e5c49212e9adeb1064d918976283))
* add Spanish text normalizer and hook-block script parser ([e1aecf9](https://github.com/yabbadabbadev/voice-teleprompter/commit/e1aecf9684351556066966adb5c9d437330544a4))
* **editor:** drag-and-drop and picker upload for .txt/.md scripts ([#29](https://github.com/yabbadabbadev/voice-teleprompter/issues/29)) ([88d896d](https://github.com/yabbadabbadev/voice-teleprompter/commit/88d896da8c9b1655dc435ccb9b226139324abe44))
* **editor:** show build version badge and add release-please ([#30](https://github.com/yabbadabbadev/voice-teleprompter/issues/30)) ([404ae0e](https://github.com/yabbadabbadev/voice-teleprompter/commit/404ae0ec5322a1d79b81bd4df2ce14a37cb6b1aa))
* implement PrompterView, smooth scroll, HUD, DebugDrawer, and App wiring ([fe2e7da](https://github.com/yabbadabbadev/voice-teleprompter/commit/fe2e7dabdda56bc75868ce4cd143ba439b5a1d0a))
* implement Spanish fuzzy AlignmentEngine with anti-jitter and long-jump guards ([834aa25](https://github.com/yabbadabbadev/voice-teleprompter/commit/834aa25f6eb69c8c65ccf91faa4ef3d4a1e7bbfc))
* localStorage persistence and plain-text EditorView (Slice 5) ([ae171a9](https://github.com/yabbadabbadev/voice-teleprompter/commit/ae171a9d83a9f31bc2f41783b3e6689cef0acff1))
* pluggable WebSpeechProvider with auto-reconnect and error handling (Slice 4) ([fd0e7b4](https://github.com/yabbadabbadev/voice-teleprompter/commit/fd0e7b41a6bd06bac98c06b85fbf1d9a845f0b64))
* PrompterView, smooth scroll, HUD, DebugDrawer, and App wiring (Slice 6) ([08a7b93](https://github.com/yabbadabbadev/voice-teleprompter/commit/08a7b9385aa01e274948f5a3af415f92230594ec))
* **pwa:** add web app manifest, icons, offline app shell, and offline indicator ([73ac4e8](https://github.com/yabbadabbadev/voice-teleprompter/commit/73ac4e8b79035a263b561417d1fd1022e1d49284))
* **pwa:** add web app manifest, icons, offline app shell, and offline indicator ([a8fe044](https://github.com/yabbadabbadev/voice-teleprompter/commit/a8fe0447364d2147539d32ee8697213e8d6615e3))
* scaffold Vite + React + TypeScript teleprompter and core types (Slice 1) ([d43d9ef](https://github.com/yabbadabbadev/voice-teleprompter/commit/d43d9ef2cdde8e648146e90790e9c44ec68eef0c))
* Spanish fuzzy AlignmentEngine with anti-jitter and long-jump guards (Slice 3) ([b15b185](https://github.com/yabbadabbadev/voice-teleprompter/commit/b15b185cb936fe83796c6a120206ed29b6eb1f51))
* Spanish normalizer and hook-block script parser (Slice 2) ([60527dd](https://github.com/yabbadabbadev/voice-teleprompter/commit/60527dd1bb63739e5619972092c0386c3aa1c856))
* **ui:** add native dialog modal with ES-ISO visual keyboard diagram ([2b0472d](https://github.com/yabbadabbadev/voice-teleprompter/commit/2b0472d29559d39e901de707aeda7e3292991542))
* **ui:** add native dialog modal with ES-ISO visual keyboard diagram ([4b9da05](https://github.com/yabbadabbadev/voice-teleprompter/commit/4b9da05ea303de1809e7722e62e84f7e4aeddb36))


### Bug Fixes

* **a11y:** respect coarse-pointer --target-size on compact HUD buttons ([1fb747b](https://github.com/yabbadabbadev/voice-teleprompter/commit/1fb747b7a642ce0f7e0f9431c52e79241ca7f669))
* address StrictMode purity, lazy engine ref, and auto-scroll snap on jump ([1142613](https://github.com/yabbadabbadev/voice-teleprompter/commit/1142613075200d9ac6188fd245bedcd24236a307))
* guard stale onend events and clamp maxReconnectDelayMs ([06de71b](https://github.com/yabbadabbadev/voice-teleprompter/commit/06de71b1fc625037db2062091ad8b6aa03d78628))
* **ui:** remove duplicate css rule, vacuous drag check, and add key hover preview ([0de78a5](https://github.com/yabbadabbadev/voice-teleprompter/commit/0de78a54147f4d11045c0465d21ebcc07f564b0e))
* use Map for SPANISH_NUMBERS to avoid Object.prototype collisions ([32ded17](https://github.com/yabbadabbadev/voice-teleprompter/commit/32ded1797f796001f5e5674ef92254cca81e88b7))
