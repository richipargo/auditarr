# Changelog

## [1.4.1](https://github.com/richipargo/auditarr/compare/v1.4.0...v1.4.1) (2026-12-31)


### Bug Fixes

* **alerts:** restrict acknowledgment to high and urgent notifications ([1e89458](https://github.com/richipargo/auditarr/commit/1e89458fab2239519a575051ce0506cc9b20a593))
* **deps:** upgrade vue-router to v5 to resolve Volar plugin warning ([9cb5591](https://github.com/richipargo/auditarr/commit/9cb55910974350c8b1d9bf3f849b126bb9100e7d))

## [1.4.0](https://github.com/richipargo/auditarr/compare/v1.3.0...v1.4.0) (2026-12-31)


### Features

* **relay:** add Apprise API relay for urgent/critical notifications ([db68274](https://github.com/richipargo/auditarr/commit/db68274a784047b407184407c0242cd971fbacda))

## [1.3.0](https://github.com/richipargo/auditarr/compare/v1.2.0...v1.3.0) (2026-12-30)


### Features

* add alert acknowledgment triage, upstream relay min priority, and fix db:prune task path ([57791be](https://github.com/richipargo/auditarr/commit/57791beff29e09ef5043c83f1c05a3c1a4369a9e))

## [1.2.0](https://github.com/richipargo/auditarr/compare/v1.1.0...v1.2.0) (2026-12-30)


### Features

* **ui:** redesign frontend with Swiss Ops hairline ledger theme ([12f120c](https://github.com/richipargo/auditarr/commit/12f120c82916c30f8ccbf49dbc59fd8acc75f22f))

## [1.1.0](https://github.com/richipargo/auditarr/compare/v1.0.0...v1.1.0) (2026-12-30)


### Features

* **dashboard:** replace homepage with event breakdown dashboard and /api/stats ([f8382e2](https://github.com/richipargo/auditarr/commit/f8382e2870e21a08a92290c0f6877fd424fc496d))

## 1.0.0 (2026-12-30)


### Features

* add Prowlarr, Zerobyte, and Portabase support plus POST /api ([ac783a6](https://github.com/richipargo/auditarr/commit/ac783a62e713c1dad6c49e3973fc0f322c3f9fce))
* add webhooks, priority/tag filters, SSE live stream, retention, export, relay, and hardening ([d5eae5a](https://github.com/richipargo/auditarr/commit/d5eae5aaa5fae3421658b235ab873459b13cbd1e))
* preserve raw webhook JSON and show collapsible viewer in modal ([83d5ea7](https://github.com/richipargo/auditarr/commit/83d5ea7905ba0b9cdb5ca400da2132db1cfd3dfd))
* **release:** add release-please versioning and embed release version in Docker image ([a53a543](https://github.com/richipargo/auditarr/commit/a53a543d4272b3253390c6781d32e65253e1e622))
* **ui:** add triage controls, bulk delete, setup panel, token auth, and mobile polish ([bed6da8](https://github.com/richipargo/auditarr/commit/bed6da881bdd03fa32e2814b96e70d8239ced35a))


### Bug Fixes

* **docker:** run builder natively on BUILDPLATFORM to fix arm64 build hang ([3cc3e7f](https://github.com/richipargo/auditarr/commit/3cc3e7f201659022a1357610e060f36e20cd070d))
* remediate Docker persistence, migrations, API bugs, UI, and tests ([d6948df](https://github.com/richipargo/auditarr/commit/d6948dfaf14b27a741477c29e0485e94173852d3))


### Performance Improvements

* **docker:** slim image with bookworm-slim, standalone migrator, and bundled icons ([d5bb19c](https://github.com/richipargo/auditarr/commit/d5bb19c427f52ee6cf885baeee2d056c8f1911f9))
