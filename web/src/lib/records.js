import { request } from './api'
import { localDate } from './format'
import { PHOTO_SOURCE, UNVERIFIED } from './recordLabels'

export { isPhotoRecord, isUnverified } from './recordLabels'

async function save(action, patient, row, photo) {
  try {
    await request(action, patient.patient_id, { photo, row: { patient_id: patient.patient_id, ...row } })
    return null
  } catch (error) {
    return error
  }
}

export function saveTodayCheckin(patient, fields) {
  const row = { ...fields, record_date: localDate() }
  if (fields.systolic_mmhg != null && fields.diastolic_mmhg != null) row.capture_status = 'recorded'
  return save('checkin', patient, row)
}

export function saveMeasurement(patient, { key, label, unit = null, value = null, text = null }) {
  return save('measure', patient, {
    record_date: localDate(), item_key: key, item_label: label, value_num: value, value_text: text, unit,
  })
}

export async function savePhotoRecord(patient, { recordType, recordDate, dataUrl }) {
  const recordId = 'REC-' + crypto.randomUUID()
  const error = await save('record', patient, {
    record_id: recordId, record_date: recordDate, record_type: recordType,
    source_label: PHOTO_SOURCE + '·' + UNVERIFIED,
    record_text: `老人拍照上传的${recordType}照片。照片里的文字还没有识别和核对，请以原图为准。`,
    text_status: 'unverified_photo',
  }, dataUrl)
  return { error, recordId }
}

export async function markRecordVerified(record) {
  try {
    await request('verify', record.patient_id, { recordId: record.record_id })
    return null
  } catch (error) {
    return error
  }
}

export function saveTextRecord(patient, { recordDate, recordType, recordText }) {
  return save('record', patient, {
    record_id: 'REC-' + crypto.randomUUID(), record_date: recordDate, record_type: recordType,
    source_label: '家属手动录入', record_text: recordText, text_status: 'confirmed_demo',
  })
}

// 把照片缩小后再保存，避免占满浏览器空间
export function compressImage(file, maxSize = 900) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(new Error('无法读取这张图片'))
      image.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(image.width * scale)
        canvas.height = Math.round(image.height * scale)
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.75))
      }
      image.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}
