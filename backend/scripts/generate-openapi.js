const fs=require('node:fs')
const path=require('node:path')
const {z}=require('zod')
const auth=require('../src/modules/auth/auth.validators')
const plants=require('../src/modules/plants/plants.validators')
const care=require('../src/modules/care/care.validators')
const users=require('../src/modules/users/users.validators')
const recommendation=require('../src/modules/recommendations/recommendations.validators')
const chat=require('../src/modules/chat/chat.validators')
const orders=require('../src/modules/orders/orders.validators')
const commercial=require('../src/modules/commercials/commercials.validators')
const gifting=require('../src/modules/gifting/gifting.validators')

const object=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false})
const string={type:'string'}
const integer={type:'integer'}
const boolean={type:'boolean'}
const doc={openapi:'3.1.0',info:{title:'GreeLooker API',version:'1.0.0',description:'Authenticated application operations. Responses use the success/data envelope unless documented otherwise. Server-side validation enforces ownership, revisions, rate limits and business rules.'},servers:[{url:'/'}],security:[{bearerAuth:[]}],paths:{},components:{securitySchemes:{bearerAuth:{type:'http',scheme:'bearer',bearerFormat:'JWT'},razorpaySignature:{type:'apiKey',in:'header',name:'x-razorpay-signature'},notificationSecret:{type:'apiKey',in:'header',name:'x-greelooker-notification-secret'}},schemas:{Success:object({success:{const:true},data:{}},['success','data']),Error:object({success:{const:false},message:string,errors:{type:'array',items:{}}},['success','message'])}}}
const response=(description,schema)=>({description,content:{'application/json':{schema}}})
const errors=Object.fromEntries([400,401,403,404,409,413,429,503].map(code=>[String(code),response(({400:'Invalid request',401:'Authentication required',403:'Forbidden',404:'Not found',409:'Conflicting state',413:'Body too large',429:'Rate limited',503:'Service unavailable'})[code],{$ref:'#/components/schemas/Error'})]))
doc.components.responses=Object.fromEntries(Object.entries(errors).map(([code,value])=>['Error'+code,value]))
const errorRefs=Object.fromEntries(Object.keys(errors).map(code=>[code,{['$ref']:'#/components/responses/Error'+code}]))
function add(method,url,summary,{schema,publicRoute=false,admin=false,created=false,query=[],security,raw=false,health=false}={}){
  const operation={summary,tags:[admin?'Admin':url.split('/')[2]||'Service'],responses:{[created?'201':'200']:response('Successful response',health?object({status:string}):{$ref:'#/components/schemas/Success'}),...(health?{'503':response('Not ready',object({status:string}))}:errorRefs)}}
  if(publicRoute)operation.security=[]
  if(security)operation.security=[{[security]:[]}]
  if(admin)operation.description='Requires an authenticated administrator.'
  const parameters=[...url.matchAll(/\{([^}]+)\}/g)].map(([,name])=>({name,in:'path',required:true,schema:string}))
  for(const name of query)parameters.push({name,in:'query',required:name==='revision',schema:string})
  if(parameters.length)operation.parameters=parameters
  if(raw)operation.requestBody={required:true,content:Object.fromEntries(['image/jpeg','image/png','image/webp'].map(type=>[type,{schema:{type:'string',format:'binary',description:'Maximum 5 MB'}}]))}
  else if(schema){
    const json=schema._zod?z.toJSONSchema(schema,{unrepresentable:'any'}):schema
    delete json.$schema
    operation.requestBody={required:true,content:{'application/json':{schema:json}}}
  }
  doc.paths[url]??={}
  doc.paths[url][method]=operation
}

const pub={publicRoute:true}
add('get','/health/live','Process liveness',{...pub,health:true})
add('get','/health/ready','Database and migration readiness',{...pub,health:true})
for(const [route,summary,schema,created] of [['register','Create account',auth.registerSchema,true],['login','Password login',auth.loginSchema],['google','Verify Google credential',auth.googleAuthSchema],['forgot-password','Request password reset',auth.forgotPasswordSchema],['reset-password','Consume password reset token',auth.resetPasswordSchema]])add('post','/api/auth/'+route,summary,{...pub,schema,created})
add('get','/api/auth/me','Current account')
add('get','/api/plants','Catalog',pub)
add('get','/api/plants/{id}','Plant details',pub)
add('get','/api/plants/catalog/search','Search catalog',{...pub,query:['q']})
add('get','/api/plants/{id}/shop','Plant shop availability',pub)
add('get','/api/plants/wishlist','Saved plants')
add('put','/api/plants/wishlist/{id}','Save plant')
add('delete','/api/plants/wishlist/{id}','Remove saved plant')
add('get','/api/plants/identify/info','Identification availability and species')
add('post','/api/plants/identify','Identify plant photo',{raw:true})
add('get','/api/plants/user-plants/me','List collection')
add('post','/api/plants/user-plants','Add individual collection plant',{schema:plants.addUserPlantSchema,created:true})
add('put','/api/plants/user-plants/{id}','Edit plant and schedules',{schema:care.editPlantSchema})
add('delete','/api/plants/user-plants/{id}','Remove collection entry')
add('put','/api/plants/user-plants/{id}/check-in','Record survival check-in',{schema:object({status:{enum:['alive','died']}})})
add('get','/api/users/profile','Profile')
add('put','/api/users/profile','Edit profile',{schema:users.updateProfileSchema})
add('get','/api/users/growing-conditions','Saved growing conditions')
add('put','/api/users/growing-conditions','Update growing conditions',{schema:recommendation.recommendSchema.partial()})
add('get','/api/users/ai-consent','Optional learning preference')
add('put','/api/users/ai-consent','Grant or withdraw optional learning consent',{schema:object({enabled:boolean,noticeVersion:{const:'2026-12-v1'}})})
add('get','/api/users/care-tasks','Due care tasks')
add('get','/api/users/care-log','Paginated care history',{query:['plantId','before','beforeId','limit']})
add('post','/api/users/care-log','Record care action',{schema:care.logCareSchema,created:true})
add('put','/api/users/care-log/{id}','Edit care entry',{schema:care.editLogSchema})
add('delete','/api/users/care-log/{id}','Delete care entry',{query:['revision']})
add('post','/api/recommend','Rank compatible plants',{schema:recommendation.recommendSchema})
add('put','/api/recommend/feedback','Save or clear recommendation vote',{schema:object({request_id:string,plant_id:integer,vote:{enum:[-1,0,1]}})})
add('post','/api/chat','Local plant assistant',{schema:chat.chatMessageSchema})
add('get','/api/orders/products/{source}','Live shop catalog',pub)
add('post','/api/orders/quote','Calculate price and delivery',{schema:orders.quoteSchema})
add('post','/api/orders','Reserve stock and create payment session',{schema:orders.createOrderSchema,created:true})
add('get','/api/orders','My orders',{query:['before']})
add('get','/api/orders/{id}','Order detail')
for(const action of ['payment','cancel','refresh'])add('post','/api/orders/{id}/'+action,action+' order')
add('post','/api/orders/{id}/verify','Verify checkout signature',{schema:orders.verifySchema})
add('post','/api/orders/webhook','Receive signed Razorpay event',{security:'razorpaySignature',schema:{type:'object'}})
add('post','/api/gifting/enquiry','Submit gifting enquiry',{schema:gifting.enquirySchema,created:true})
add('get','/api/gifting/enquiry','My gifting enquiries')
add('post','/api/commercials/quote','Submit commercial enquiry',{...pub,schema:commercial.commercialQuoteSchema,created:true})
add('get','/api/notifications','Notification inbox',{query:['before']})
add('get','/api/notifications/unread','Unread count')
add('get','/api/notifications/preferences','Notification preferences')
add('put','/api/notifications/preferences','Change notification preferences',{schema:object({waterReminder:boolean,weeklyReport:boolean,orderUpdates:boolean,careReminder:boolean},['waterReminder','weeklyReport','orderUpdates'])})
add('post','/api/notifications/verify/request','Request verified contact challenge',{schema:object({phone:string},[])})
add('post','/api/notifications/verify/confirm','Confirm contact challenge',{schema:object({code:string})})
add('put','/api/notifications/read-all','Mark all notifications read')
add('put','/api/notifications/{id}/read','Mark notification read')
add('post','/api/notifications/webhook','Receive authenticated SMS delivery report',{security:'notificationSecret',schema:{type:'object'}})
const admin={admin:true}
for(const [route,summary,query] of [['summary','Dashboard summary'],['inventory','Inventory'],['delivery','Delivery rates',['after','search']],['orders','Orders',['before','status']],['orders/{id}','Order detail'],['enquiries/{kind}','Enquiries',['before','status']],['notifications','Notification delivery',['status']]])add('get','/api/admin/'+route,summary,{...admin,query})
add('put','/api/admin/inventory/{source}/{id}','Update stock and price',{...admin,schema:object({stockOnHand:integer,priceMinor:integer,active:boolean,version:string,reason:string})})
add('put','/api/admin/delivery/{pincode}','Update delivery rate',{...admin,schema:object({priceMinor:integer,active:boolean,version:{type:['string','null']}})})
add('put','/api/admin/orders/{id}/status','Update fulfilment',{...admin,schema:object({status:{enum:['shipped','delivered']}})})
for(const action of ['reconcile','resolve-review'])add('post','/api/admin/orders/{id}/'+action,action+' order',admin)
add('put','/api/admin/enquiries/{kind}/{id}','Update enquiry status',{...admin,schema:object({status:{enum:['new','contacted','closed']},expectedStatus:{enum:['new','contacted','closed']}})})

const target=path.resolve(__dirname,'../../docs/openapi.json')
const content=JSON.stringify(doc,null,2)+'\n'
if(process.argv.includes('--check')){
  if(fs.readFileSync(target,'utf8').replace(/\r\n/g,'\n')!==content)throw Error('OpenAPI document is stale')
}else fs.writeFileSync(target,content)
