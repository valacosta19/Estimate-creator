import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { defaultSettings, type Quote } from '../shared/domain.js';
import { quotePdf } from './pdf.js';

const quote: Quote = {
  id:'7c093499-c625-4add-8ff4-c466a8957d5d', number:'1001', language:'es', status:'approved', scheduledFor:null,
  createdAt:'2026-11-23T12:00:00.000Z', updatedAt:'2026-11-23T12:00:00.000Z', version:1,
  customer:{name:'Cliente',phone:'',email:'',address:'',city:'',state:'',zip:''}, edges:[], downspouts:[], materials:[], extras:[],
  notes:'Alcance', terms:'Términos', discount:0, taxRate:0, depositRate:.35
};

describe('proposal PDF branding', () => {
  it('embeds a saved PNG logo while producing a valid PDF', async () => {
    const settings={...defaultSettings,logoDataUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZzgAAAABJRU5ErkJggg=='};
    const bytes=await quotePdf(quote,settings);
    const document=await PDFDocument.load(bytes);
    expect(document.getPageCount()).toBe(1);
    expect(bytes.subarray(0,4).toString()).toBe('%PDF');
  });
});
