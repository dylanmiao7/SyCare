import test from 'node:test'
import assert from 'node:assert/strict'
import { spokenText, speak, stopVoice } from './voice.js'

test('朗读血压、时间及电话号码，保留日期和普通数值', () => {
  assert.equal(spokenText('08:00 测得 130/78 mmHg。'), '8点整 测得 高压130，低压78 毫米汞柱。')
  assert.equal(spokenText('12/25 记录，拨打 120。高压 120。'), '12/25 记录，拨打幺二零。高压 120。')
})

test('同一时刻只读一条消息，切换音色后不继续读旧句子', () => {
  const spoken = []
  const voices = [{ lang: 'zh-CN', voiceURI: 'one', name: 'one' }, { lang: 'zh-CN', voiceURI: 'two', name: 'two' }]
  globalThis.window = { speechSynthesis: { getVoices: () => voices, cancel() {}, speak: phrase => spoken.push(phrase) } }
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
  try {
    speak('第一句。第二句。', { voice: 'one', rate: 1 }, () => {})
    speak('换一个声音。', { voice: 'two', rate: 0.85 }, () => {})
    spoken[0].onend()
    assert.equal(spoken.length, 2)
    assert.equal(spoken[1].voice, voices[1])
    assert.ok(spoken[1].rate < spoken[0].rate)
  } finally {
    stopVoice()
    delete globalThis.window
    delete globalThis.SpeechSynthesisUtterance
  }
})
