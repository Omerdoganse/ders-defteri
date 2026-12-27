import {build} from 'vite';
import {writeFileSync} from 'node:fs';
await build({base:'./',build:{outDir:'android/assets/linked',target:'es2020',cssCodeSplit:false,assetsInlineLimit:1e6,
  rollupOptions:{input:'src/main.jsx',output:{format:'iife',inlineDynamicImports:true,entryFileNames:'app.js',assetFileNames:'[name][extname]'}}}});
writeFileSync('android/assets/linked/index.html','<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="style.css"><div id="root"></div><script src="app.js"></script></html>');

