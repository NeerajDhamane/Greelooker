import api from '../../api/client'

export const PHOTO_TYPES=['image/jpeg','image/png','image/webp']
export async function identifyPlant(file) {
  if(!PHOTO_TYPES.includes(file.type)||file.size>5*1024*1024) throw new Error('Choose a JPEG, PNG or WebP photo up to 5 MB.')
  const response=await api.post('/plants/identify',await file.arrayBuffer(),{headers:{'Content-Type':file.type},timeout:15000})
  return response.data.data
}
