import fs from 'node:fs';
import {NtExecutable,NtExecutableResource,Resource,Data} from 'resedit';
const {version}=JSON.parse(fs.readFileSync('package.json','utf8'));
const file=process.argv[2]||'release-final/win-unpacked/Lotus.exe';
const exe=NtExecutable.from(fs.readFileSync(file));
const resources=NtExecutableResource.from(exe);
const info=Resource.VersionInfo.fromEntries(resources.entries)[0];
info.setFileVersion(version,1033);
info.setProductVersion(version,1033);
info.setStringValues({lang:1033,codepage:1200},{
 CompanyName:'Lotus',FileDescription:'Lotus',ProductName:'Lotus',
 InternalName:'Lotus',OriginalFilename:'Lotus.exe',ProductVersion:version,FileVersion:version,
 LegalCopyright:'Copyright © Lotus'
});
info.outputToResourceEntries(resources.entries);
for(const entry of [...resources.entries]){
 if(entry.type===3||entry.type===14)resources.entries.splice(resources.entries.indexOf(entry),1);
}
Resource.IconGroupEntry.replaceIconsForResource(resources.entries,1,1033,
 Data.IconFile.from(fs.readFileSync('build/icon.ico')).icons.map(i=>i.data));
resources.outputResource(exe);
fs.writeFileSync(file,new Uint8Array(exe.generate()));