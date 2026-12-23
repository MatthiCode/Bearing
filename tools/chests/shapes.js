// contours d'origine, sans le creux de la plaque
const fs=require('fs');global.self=global;require('../../icons.js');
const PL={commun:['M18.82 8.82C18.82 12.99 22.57 14.55 17.11 14.73C16.6 14.74 12.53 16.46 11.98 16.46C11.43 16.46 7.36 14.74 6.84 14.73C1.38 14.55 5.14 12.99 5.14 8.66V7.8C6.85 6.93 9.15 5.2 11.98 5.2C14.81 5.2 17.03 7.09 18.82 7.8Z',8.3,23],rare:['M17.11 6.84C17.11 10.97 22.57 13.52 17.11 13.69C16.6 13.7 12.53 15.4 11.98 15.4C11.43 15.4 7.36 13.7 6.84 13.69C1.38 13.52 6.84 11.12 6.84 6.84V5.99C8.55 5.13 9.15 3.42 11.98 3.42C14.81 3.42 15.32 5.29 17.11 5.99Z',7.3,21.86],epique:['M17.11 8.55C17.11 12.68 22.57 15.23 17.11 15.4C16.6 15.41 12.53 17.11 11.98 17.11C11.43 17.11 7.36 15.41 6.84 15.4C1.38 15.23 6.84 12.83 6.84 8.55V7.7C8.55 6.84 9.15 5.13 11.98 5.13C14.81 5.13 15.32 7 17.11 7.7Z',9,23.57]};
exports.A={};for(const [r,k] of [['commun','ChestRare'],['rare','ChestEpic'],['epique','ChestLegend']]){const [sh,lock]=[...self.ICONS[k].matchAll(/ d="([^"]+)"/g)].map(m=>m[1]),i=sh.indexOf('Z')+1,box=sh.slice(0,i),lid=sh.slice(i);
 const b0=box.indexOf('23.04 '),b1=box.indexOf('0.921452 ');const e=box.indexOf('C',b1);
 let boxClean='M'+box.slice(b0,e)+'Z';
 // couvercle : du haut droit jusqu'au bas droit, puis droit vers le bas gauche
 const lb=r==='commun'?['22.7877 7.79695','1.17375 7.79695']:r==='rare'?['23.0977 6.84377','0.855519 6.84377']:['23.0977 8.55471','0.855519 8.55471'];
 const x=lid.indexOf(lb[0])+lb[0].length,y=lid.indexOf(lb[1])+lb[1].length;let lidClean=lid.slice(0,x)+'L'+lb[1]+lid.slice(y);
 exports.A[r]={boxClean,lidClean,lock,plate:PL[r][0],seam:PL[r][1],bot:PL[r][2]}}
