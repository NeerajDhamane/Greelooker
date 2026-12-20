const {randomUUID}=require('node:crypto')

function log(level,event,fields={}) {
  if(process.env.NODE_ENV==='test')return
  const record=JSON.stringify({time:new Date().toISOString(),level,event,...fields})
  if(level==='error') console.error(record)
  else console.log(record)
}

function requestContext(req,res,next) {
  const id=randomUUID()
  req.requestId=id
  res.setHeader('X-Request-ID',id)
  const started=process.hrtime.bigint()
  res.once('finish',()=>{
    // Only the matched route pattern is logged. Never log bodies, tokens,
    // query strings, user identifiers, or arbitrary unmatched URLs.
    const route=req.route?.path
    log(res.statusCode>=500?'error':'info','http_request',{
      requestId:id,method:req.method,route:typeof route==='string'?route:'unmatched',
      status:res.statusCode,durationMs:Math.round(Number(process.hrtime.bigint()-started)/1e6),
    })
  })
  next()
}

module.exports={log,requestContext}
