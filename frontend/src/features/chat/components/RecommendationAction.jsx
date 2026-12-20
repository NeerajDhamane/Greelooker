import { useState } from 'react'
import toast from 'react-hot-toast'
import { addCollectionPlant,isDuplicate } from '../../care/care-api'
import { useChat } from '../useChat'
import PlantPurchaseAction from '../../shop/components/PlantPurchaseAction'
import RecommendationFeedback from '../../recommendations/components/RecommendationFeedback'

const rooms = ['Bedroom', 'Living Room', 'Balcony', 'Office', 'Kitchen', 'Bathroom']

const RecommendationAction = ({ plant, messageId, added }) => {
  const { markAdded, close } = useChat()
  const [room, setRoom] = useState('Living Room')
  const [saving, setSaving] = useState(false)
  const add = async () => {
    setSaving(true)
    try {
      const payload={plant_id:plant.id,room,recommendation_request_id:plant.recommendationRequestId,acquisition_key:messageId+'-'+plant.id}
      try{await addCollectionPlant(payload)}catch(error){
        if(!isDuplicate(error))throw error
        if(!window.confirm('A similar plant is already in this room. Add another individual plant?'))return
        await addCollectionPlant({...payload,allow_duplicate:true})
      }
      markAdded(messageId, plant.id)
      window.dispatchEvent(new Event('gl-collection-updated'))
      toast.success(`${plant.name} added to My Plants`)
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not add plant. Please try again.')
    } finally { setSaving(false) }
  }
  return (
    <div style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:'8px', marginTop:'8px' }}>
      <span><strong>{plant.name}</strong>{plant.scientificName && <><br /><i>{plant.scientificName}</i></>}{plant.confidence != null && <> · {Math.round(plant.confidence*100)}% model confidence</>}</span>
      {plant.id == null ? <small>Catalog entry unavailable</small> : <>
      <select aria-label={`Room for ${plant.name}`} value={room} onChange={event => setRoom(event.target.value)} disabled={added || saving}>
        {rooms.map(value => <option key={value}>{value}</option>)}
      </select>
      <button type="button" aria-label={added ? "Added" : "I already have it — Add to My Plants"} onClick={add} disabled={added || saving}>{added ? 'Added' : saving ? 'Adding…' : 'I already have it'}</button>
      <PlantPurchaseAction plant={plant} onNavigate={close} />
      </>}
      <RecommendationFeedback plant={plant} />
    </div>
  )
}

export default RecommendationAction
