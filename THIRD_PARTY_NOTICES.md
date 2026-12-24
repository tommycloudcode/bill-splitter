# Third-Party Notices

Split Ledger is licensed under the Apache License 2.0 (see `LICENSE`). The production site bundles the following third-party open-source packages, each licensed under the MIT License.

## Bundled runtime dependencies

| Package | Version | License | Copyright |
| --- | --- | --- | --- |
| [react](https://www.npmjs.com/package/react) | 18.3.1 | MIT | Copyright (c) Facebook, Inc. and its affiliates. |
| [react-dom](https://www.npmjs.com/package/react-dom) | 18.3.1 | MIT | Copyright (c) Facebook, Inc. and its affiliates. |
| [scheduler](https://www.npmjs.com/package/scheduler) | 0.23.2 | MIT | Copyright (c) Facebook, Inc. and its affiliates. |
| [loose-envify](https://www.npmjs.com/package/loose-envify) | 1.4.0 | MIT | Copyright (c) 2015 Andres Suarez |
| [js-tokens](https://www.npmjs.com/package/js-tokens) | 4.0.0 | MIT | Copyright (c) 2014-2018 Simon Lydell |
| [html-to-image](https://www.npmjs.com/package/html-to-image) | 2.3.3 | MIT | Copyright (c) 2017-2026 W.Y. |

## MIT License

The MIT License applies to the packages listed above:

```text
MIT License

Copyright notices for each package are listed in the table above.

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

## Build and development tooling

The site is built with [Vite](https://vite.dev/) 6.4.6, released under the MIT License:

```text
Copyright (c) 2019-present, VoidZero Inc. and Vite contributors
```

Vite's transitive build dependencies are not shipped as separate runtime packages in the production app; their licenses are recorded in `package-lock.json` and their respective `node_modules` packages.

## Keeping this file up to date

After dependency changes, review the production dependency graph and licenses with:

```sh
npm ls --omit=dev --all
```

Update the versions, copyright lines, and license text above if any dependency changes or is added.
