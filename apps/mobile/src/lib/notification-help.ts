export function needsRestrictedSettingsHelp(sideload:boolean, sdk:number, access:boolean){
 return sideload && sdk >= 33 && !access;
}
