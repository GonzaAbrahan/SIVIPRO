export function parseCsv(text) {
 text=text.replace(/^\uFEFF/,'');
 const delimiter=text.split(/\r?\n/,1)[0].includes(';')?';':',';
 const rows=[]; let row=[],value='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=c;continue;}
  if(c==='"'){if(value||closed)throw Error('Comillas inválidas en CSV');quoted=true;}
  else if(c===delimiter){row.push(value);value='';closed=false;}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(v=>v.trim()))rows.push(row);row=[];value='';closed=false;}
  else {if(closed)throw Error('Contenido después de cerrar comillas');value+=c;}
 }
 if(quoted)throw Error('Comillas sin cerrar');
 row.push(value);if(row.some(v=>v.trim()))rows.push(row);
 const headers=rows.shift()?.map(v=>v.trim());
 if(!headers?.length||headers.some(v=>!v)||new Set(headers).size!==headers.length)throw Error('Encabezados vacíos o duplicados');
 if(rows.length>10000)throw Error('Máximo 10.000 filas por archivo');
 return rows.map((r,i)=>{if(r.length!==headers.length)throw Error(`Fila ${i+2}: cantidad de columnas incorrecta`);return Object.fromEntries(headers.map((h,j)=>[h,r[j].trim()]));});
}
