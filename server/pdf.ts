import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Quote, Settings } from '../shared/domain.js';
import { depositAmount, lineAmount, totals } from '../shared/calculations.js';

export async function quotePdf(q:Quote,s:Settings){
  const doc=await PDFDocument.create(); const page=doc.addPage([612,792]); const font=await doc.embedFont(StandardFonts.Helvetica); const bold=await doc.embedFont(StandardFonts.HelveticaBold); const {height}=page.getSize();
  const es=q.language==='es'; const t=totals(q.materials,q.extras,q.discount,q.taxRate); let y=height-55;
  page.drawRectangle({x:0,y:height-18,width:612,height:18,color:rgb(.88,1,.24)});
  const text=(v:string,x:number,size=10,f=font)=>{page.drawText(v,{x,y,size,font:f,color:rgb(.08,.09,.08)});};
  let companyX=42;
  if(s.logoDataUrl){try{const match=s.logoDataUrl.match(/^data:(image\/(?:png|jpeg));base64,(.+)$/);if(match){const image=match[1]==='image/png'?await doc.embedPng(Buffer.from(match[2],'base64')):await doc.embedJpg(Buffer.from(match[2],'base64'));const scale=Math.min(48/image.width,42/image.height);page.drawImage(image,{x:42,y:height-76,width:image.width*scale,height:image.height*scale});companyX=102}}catch{/* Keep PDF generation resilient to legacy invalid logo data. */}}
  text(s.companyName.toUpperCase(),companyX,19,bold); y-=24; text(`${s.phone}  ·  ${s.email}`,companyX,9); y-=42;
  text(es?'PRESUPUESTO':'ESTIMATE',42,24,bold); page.drawText(`#${q.number}`,{x:470,y,size:15,font:bold}); y-=35;
  text(q.customer.name,42,13,bold); y-=17; text([q.customer.address,q.customer.city,q.customer.state,q.customer.zip].filter(Boolean).join(', '),42); y-=15; text(`${q.customer.phone}  ${q.customer.email}`,42); y-=34;
  text(es?'DESCRIPCIÓN':'DESCRIPTION',42,9,bold); page.drawText(es?'CANT.':'QTY',{x:392,y,size:9,font:bold}); page.drawText(es?'IMPORTE':'AMOUNT',{x:500,y,size:9,font:bold}); y-=12; page.drawLine({start:{x:42,y},end:{x:570,y},thickness:1}); y-=18;
  const names:Record<string,string>=es?{gutter:'Canaleta continua',downspout:'Bajada',hanger:'Soporte oculto',corner:'Esquinas','end-cap':'Tapas',sealant:'Sellador'}:{};
  for(const item of [...q.materials,...q.extras.map(e=>({id:'extra',name:e.description,quantity:e.quantity,unitPrice:e.unitPrice,unit:'ea'}))]){ text(names[item.id]??item.name,42); page.drawText(`${item.quantity} ${item.unit??''}`,{x:392,y,size:10,font}); if(s.showUnitPrices)page.drawText(`$${lineAmount(item).toFixed(2)}`,{x:500,y,size:10,font}); y-=19; }
  y-=10; page.drawLine({start:{x:350,y},end:{x:570,y},thickness:1}); y-=23; page.drawText(es?'TOTAL':'TOTAL',{x:392,y,size:13,font:bold}); page.drawText(`$${t.total.toFixed(2)}`,{x:500,y,size:13,font:bold}); y-=20; page.drawText(`${es?'Depósito':'Deposit'}: $${depositAmount(t.total,q.depositRate).toFixed(2)}`,{x:392,y,size:9,font});
  y-=55; text(es?'ALCANCE Y NOTAS':'SCOPE & NOTES',42,10,bold); y-=18; for(const line of wrap(q.notes||'—',85)){text(line,42,9);y-=13;}
  y-=22; text(es?'TÉRMINOS':'TERMS',42,10,bold); y-=16; for(const line of wrap(q.terms,90)){text(line,42,8);y-=11;}
  if(q.signature){y-=34;text(`${es?'Aprobado por':'Approved by'}: ${q.signature.signerName}`,42,10,bold);y-=15;text(new Intl.DateTimeFormat(es?'es-US':'en-US').format(new Date(q.signature.signedAt)),42,9);}
  return Buffer.from(await doc.save());
}
function wrap(v:string,n:number){const out:string[]=[];let line='';for(const word of v.split(/\s+/)){if((line+' '+word).length>n){out.push(line);line=word}else line+=(line?' ':'')+word;}if(line)out.push(line);return out;}
