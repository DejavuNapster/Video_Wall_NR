import { describe, expect, it } from 'vitest'
import { SettingsSchema } from '@shared/schema'
import { compareVersions, formatBytes, pickUpdateMode, releaseNotesText } from '@shared/update'
import { mergeSettings } from '@shared/wallPayloads'

const env = { platform: 'win32', isPackaged: true, portable: false, appImage: false, packageType: null }

describe('pickUpdateMode', () => {
  it('installer Windows, AppImage, dan .deb bisa memperbarui sendiri', () => {
    expect(pickUpdateMode(env).mode).toBe('auto')
    expect(pickUpdateMode({ ...env, platform: 'linux', appImage: true }).mode).toBe('auto')
    expect(pickUpdateMode({ ...env, platform: 'linux', packageType: 'deb' }).mode).toBe('auto')
  })

  it('portable, macOS, Linux tak dikenal, dan mode dev hanya memberi tahu (manual)', () => {
    for (const e of [
      { ...env, portable: true },
      { ...env, platform: 'darwin' },
      { ...env, platform: 'linux' },
      { ...env, isPackaged: false }
    ]) {
      const r = pickUpdateMode(e)
      expect(r.mode).toBe('manual')
      expect(r.reason).toBeTruthy()
    }
  })
})

describe('compareVersions', () => {
  it('membandingkan angka, bukan teks; awalan v diabaikan', () => {
    expect(compareVersions('0.2.13', '0.2.12')).toBeGreaterThan(0)
    expect(compareVersions('v0.10.0', '0.9.9')).toBeGreaterThan(0)
    expect(compareVersions('0.2.12', 'v0.2.12')).toBe(0)
    expect(compareVersions('0.2.11', '0.2.12')).toBeLessThan(0)
  })

  it('versi rilis lebih baru daripada prerelease dengan angka sama', () => {
    expect(compareVersions('1.0.0', '1.0.0-beta.2')).toBeGreaterThan(0)
    expect(compareVersions('1.0.0-beta.1', '1.0.0-beta.2')).toBeLessThan(0)
  })

  it('versi yang tidak bisa dibaca dianggap sama (tidak memicu update)', () => {
    expect(compareVersions('latest', '0.2.12')).toBe(0)
  })
})

describe('releaseNotesText', () => {
  it('HTML dari GitHub menjadi teks polos', () => {
    const html = '<h2>Ditambahkan</h2><ul><li><strong>Tukar panel</strong> &amp; isi slot</li><li>Skala isi</li></ul><script>x</script>'
    expect(releaseNotesText(html)).toBe('Ditambahkan\n\n• Tukar panel & isi slot\n• Skala isi\nx')
  })

  it('Markdown dari API GitHub: judul dan penekanan dibersihkan', () => {
    expect(releaseNotesText('### Diperbaiki\n\n- **Jam** tidak terpotong\n- Pesan ringkas')).toBe('Diperbaiki\n\n• Jam tidak terpotong\n• Pesan ringkas')
  })

  it('array catatan per versi digabung; kosong -> undefined; dipotong bila terlalu panjang', () => {
    expect(releaseNotesText([{ version: '1', note: 'A' }, { version: '2', note: 'B' }])).toBe('A\n\nB')
    expect(releaseNotesText('  ')).toBeUndefined()
    expect(releaseNotesText(null)).toBeUndefined()
    expect(releaseNotesText('x'.repeat(50), 10)).toBe(`${'x'.repeat(10)}…`)
  })
})

describe('pengaturan pembaruan', () => {
  it('default aktif; patch digabung, bukan diganti', () => {
    const s = SettingsSchema.parse({})
    expect(s.updates).toEqual({ autoCheck: true, autoDownload: true })
    expect(mergeSettings(s, { updates: { autoDownload: false } }).updates).toEqual({ autoCheck: true, autoDownload: false })
  })
})

describe('formatBytes', () => {
  it('satuan yang mudah dibaca', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1,5 KB')
    expect(formatBytes(122_251_270)).toBe('116,6 MB')
  })
})
