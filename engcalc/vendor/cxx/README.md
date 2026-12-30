# C++ library with exceptions

`lib.js` holds `libc++.a`, `libc++abi.a` and `libunwind.a` from `wasi-sysroot-34.0/lib/wasm32-wasip1/eh/` of the [WASI SDK 34](https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-34). The compiler package used by the Coding screen (`@yowasp/clang`, fetched from jsDelivr) has these libraries only without exceptions, so `try` and `catch` would not link.

`python3 -I strip.py in.a out.a` empties the debug sections (10 MB → 1.8 MB, 0.46 MB as gzip). The files are then written into `lib.js` as gzip in base64, so that the page also works from a folder.

License: Apache 2.0 with LLVM Exceptions, `LICENSE.txt`.
