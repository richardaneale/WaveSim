'use strict';
const {create}=require('./study.js');
const reader=require('node:readline').createInterface({input:process.stdin});
let study;
reader.on('line',line=>{
 const data=JSON.parse(line);
 if(!study)study=create(data,data.cells);
 else study.frame(...data);
});
reader.on('close',()=>console.log(JSON.stringify(study.finish())));
