import {needsRestrictedSettingsHelp} from "./notification-help";
it.each([[true,33,false,true],[true,32,false,false],[true,35,true,false],[false,36,false,false]] as const)("limits Android help to blocked sideload installs (%s, %s, %s)",(side,sdk,access,expected)=>{
 expect(needsRestrictedSettingsHelp(side,sdk,access)).toBe(expected);
});
