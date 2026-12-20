'use strict'
/*
 * Pengganti rimraf@2 yang kompatibel API-nya, khusus untuk `temp@0.9.4` (dipakai electron-winstaller /
 * target Squirrel.Windows milik electron-builder). rimraf@2 dan glob@7 di bawahnya sudah deprecated, dan
 * rimraf@4+ mengganti API callback sehingga tidak bisa dipakai `temp`. Dipasang lewat `overrides` di
 * package.json. `temp` hanya menghapus path literal (tanpa pola glob), jadi fs.rm sudah cukup.
 */
const fs = require('node:fs')

const rmOptions = (options) => ({
  recursive: true,
  force: true,
  maxRetries: options && Number.isInteger(options.maxBusyTries) ? options.maxBusyTries : 0
})

function rimraf(path, options, callback) {
  if (typeof options === 'function') {
    callback = options
    options = undefined
  }
  if (typeof callback !== 'function') throw new TypeError('rimraf: callback function required')
  fs.rm(path, rmOptions(options), (err) => callback(err || null))
}

rimraf.sync = (path, options) => fs.rmSync(path, rmOptions(options))

module.exports = rimraf
