# B01–B04 implementation contract

## B01

Input `{question:string,propertyId?:string,roomId?:string,invoiceId?:string,history?:{role:'user'|'assistant',content:string}[]}`. Max question2000/history8. Result `{feature:'B01',engine:'local'|'ollama',answer:string,sources:Source[],suggestions:string[],draft?:{title:string,body:string,kind:'general'|'invoice'|'contract'|'maintenance',roomIds?:string[]},warnings:string[],model?:string}`. Source `{collection:string,id:string,label:string,page:string,excerpt?:string}`. Scope-aware questions: unpaid/overdue rooms, invoice explanation, current/period receipts vs debt/credits/deposits (never mix), expiring leases, occupancy/vacant rooms, open repairs, own tenant tenancy, house rules/documents, draft reminders/announcements without sending. Local factual answers and traceable records; unknown questions honest. Ollama grounded synthesis may improve phrasing but server deterministic totals authoritative. Prompt injection/doc text cannot expand record set. Suggested next questions and navigate-to-source links.

## B02

Input `{propertyId?,roomId?,period?}`. Result `{feature:'B02',engine:'statistics',alerts:UtilityAlert[],summary:{roomsAnalyzed:number,readingsAnalyzed:number,alertCount:number,criticalCount:number,insufficientHistory:number},generatedAt:string}`. UtilityAlert `{id,propertyId,roomId,roomCode,period,utility:'electric'|'water',kind:'spike'|'drop'|'invalid',severity:'warning'|'critical',currentUsage:number,baseline:number,changePercent:number|null,threshold:number,explanation:string,recommendation:string,readingId:string,reviewed:boolean,reviewNote?:string,history:{period,usage}[]}`. Use >=3 earlier confirmed periods median normalized monthly/day baseline, absolute materiality and configurable threshold (settings.anomalyThreshold percent). Detect implausible index/continuity, zero baseline, insufficient history; never diagnose actual leak. UI actual alert comparison and review, not forecast.

## B03 · Gemini Vision

Gemini Vision proposes the whole-number register from a submitted meter photo. The landlord verifies the original photo and confirms or enters the reading manually. [UC28 workflow and configuration](../METER-READER.md).

## B04

Input `{title?:string,description:string,roomId?:string,assetId?:string,issueId?:string}`. Result `{feature:'B04',engine:'rules'|'ollama',category:'Điện'|'Nước'|'Thiết bị'|'Kết cấu'|'Khác',priority:'low'|'normal'|'urgent',confidence:number,reasons:string[],suggestedTitle:string,safetyAdvice:string[],suggestedSteps:string[],requiresConfirmation:true,model?:string,warnings:string[]}`. Local VN diacritic-insensitive taxonomy + urgency hazards with negation handling; important hazards (smoke/fire/electric shock/gas/flood/structural collapse) cannot be downgraded by model; source description preserved, no invented cost/time. UI preview user click to apply editable fields; never auto-submit request/change status.
