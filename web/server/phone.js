const env = process.env
export const smsReady = () =>
  Boolean(env.SMS_KEY_ID && env.SMS_KEY_SECRET && env.SMS_SIGN && env.SMS_TEMPLATE)

export async function verifyPhone(phoneNumber, verifyCode) {
  const { default: sdk } = await import('@alicloud/dypnsapi20170525')
  const client = new sdk.default({
    accessKeyId: env.SMS_KEY_ID,
    accessKeySecret: env.SMS_KEY_SECRET,
    endpoint: 'dypnsapi.aliyuncs.com',
    regionId: 'cn-hangzhou',
  })
  const base = { phoneNumber, countryCode: '86', schemeName: env.SMS_SCHEME }
  if (verifyCode) {
    const { body } = await client.checkSmsVerifyCode(
      new sdk.CheckSmsVerifyCodeRequest({ ...base, verifyCode }),
    )
    return body?.code === 'OK' && body.model?.verifyResult === 'PASS'
  }
  const { body } = await client.sendSmsVerifyCode(
    new sdk.SendSmsVerifyCodeRequest({
      ...base,
      signName: env.SMS_SIGN,
      templateCode: env.SMS_TEMPLATE,
      templateParam: JSON.stringify({ code: '##code##', min: '5' }),
      codeType: 1,
      codeLength: 6,
      validTime: 300,
      interval: 60,
      duplicatePolicy: 1,
    }),
  )
  if (body?.code !== 'OK') throw Error('SMS unavailable')
}
