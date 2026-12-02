/* 极简 PPTX 生成器：纯前端 Open XML + ZIP(store)，无外部依赖 */
(function () {
  const SA = window.SA = window.SA || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';

  /* ---- ZIP(store) ---- */
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function u16(v) { return [v & 255, (v >> 8) & 255]; }
  function u32(v) { return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]; }
  function concat(arrays) { const n = arrays.reduce((s, a) => s + a.length, 0), out = new Uint8Array(n); let p = 0; arrays.forEach(a => { out.set(a, p); p += a.length; }); return out; }
  function zip(files) {
    const enc = new TextEncoder(), locals = [], central = []; let offset = 0;
    files.forEach(f => {
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const c = crc32(data);
      const lh = concat([u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0), u32(c), u32(data.length), u32(data.length), u16(name.length), u16(0), name]);
      locals.push(lh, data);
      central.push(concat([u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0), u32(c), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name]));
      offset += lh.length + data.length;
    });
    const cd = concat(central);
    const end = concat([u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cd.length), u32(offset), u16(0)]);
    return concat([...locals, cd, end]);
  }

  /* ---- XML ---- */
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const spTreeEmpty = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>`;
  function textbox(id, name, x, y, w, h, lines, size, color, bold) {
    const paras = lines.map(t => `<a:p><a:pPr algn="l"/><a:r><a:rPr lang="zh-CN" sz="${size}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Microsoft YaHei"/><a:ea typeface="Microsoft YaHei"/></a:rPr><a:t>${esc(t)}</a:t></a:r><a:endParaRPr lang="zh-CN"/></a:p>`).join('');
    return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
      `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>` +
      `<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"/><a:lstStyle/>${paras}</p:txBody></p:sp>`;
  }
  function slideXml(s, i) {
    const cover = i === 0;
    const bg = cover ? '4B3A9E' : 'FFFFFF';
    const titleColor = cover ? 'FFFFFF' : '46379B';
    const bodyColor = cover ? 'F3E9FF' : '3C3654';
    const body = textbox(3, 'Body', 914400, 2100000, 10300000, 3600000, (s.bullets || []).slice(0, 8).map(b => '• ' + b), cover ? 2200 : 1900, bodyColor, false);
    const title = textbox(2, 'Title', 914400, 780000, 10300000, 1100000, [s.title || '未命名'], 3600, titleColor, true);
    const deco = `<p:sp><p:nvSpPr><p:cNvPr id="4" name="bar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="1820000"/><a:ext cx="1500000" cy="70000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${cover ? 'FFD4E8' : '9C86EC'}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
    return head + `<p:sld xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${spTreeEmpty}${title}${deco}${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }
  const themeXml = head + `<a:theme xmlns:a="${NS_A}" name="WhaleCloud">
<a:themeElements><a:clrScheme name="WhaleCloud">
<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
<a:dk2><a:srgbClr val="3C3654"/></a:dk2><a:lt2><a:srgbClr val="F7F5FB"/></a:lt2>
<a:accent1><a:srgbClr val="7C6CF0"/></a:accent1><a:accent2><a:srgbClr val="F291B8"/></a:accent2>
<a:accent3><a:srgbClr val="5BB8A6"/></a:accent3><a:accent4><a:srgbClr val="E0A55D"/></a:accent4>
<a:accent5><a:srgbClr val="6E9BE8"/></a:accent5><a:accent6><a:srgbClr val="B184E0"/></a:accent6>
<a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme>
<a:fontScheme name="WhaleCloud"><a:majorFont><a:latin typeface="Microsoft YaHei"/><a:ea typeface="Microsoft YaHei"/></a:majorFont><a:minorFont><a:latin typeface="Microsoft YaHei"/><a:ea typeface="Microsoft YaHei"/></a:minorFont></a:fontScheme>
<a:fmtScheme name="WhaleCloud"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
<a:lnStyleLst><a:ln><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

  SA.makePptxBlob = function (slides, title) {
    slides = (slides && slides.length ? slides : [{ title: '空白', bullets: [''] }]).slice(0, 40);
    const files = [];
    let ct = head + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>` +
      `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>` +
      `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>` +
      `<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>` +
      `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>` +
      `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>`;
    slides.forEach((_, i) => ct += `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);
    ct += '</Types>';
    files.push({ name: '[Content_Types].xml', data: ct });
    files.push({ name: '_rels/.rels', data: head + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>` });
    files.push({ name: 'docProps/core.xml', data: head + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title || '学习汇报')}</dc:title><dc:creator>鲸云学习台</dc:creator><cp:lastModifiedBy>鲸云学习台</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">2026-12-02T00:00:00Z</dcterms:created></cp:coreProperties>` });
    files.push({ name: 'docProps/app.xml', data: head + `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>鲸云学习台</Application><Slides>${slides.length}</Slides></Properties>` });

    let sldIds = '', presRels = `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`;
    slides.forEach((_, i) => { sldIds += `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`; presRels += `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`; });
    files.push({ name: 'ppt/presentation.xml', data: head + `<p:presentation xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${sldIds}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>` });
    files.push({ name: 'ppt/_rels/presentation.xml.rels', data: head + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels}</Relationships>` });

    files.push({ name: 'ppt/slideMasters/slideMaster1.xml', data: head + `<p:sldMaster xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${spTreeEmpty}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>` });
    files.push({ name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: head + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>` });
    files.push({ name: 'ppt/slideLayouts/slideLayout1.xml', data: head + `<p:sldLayout xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}" type="blank" preserve="1"><p:cSld><p:spTree>${spTreeEmpty}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` });
    files.push({ name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: head + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>` });
    files.push({ name: 'ppt/theme/theme1.xml', data: themeXml });
    slides.forEach((s, i) => {
      files.push({ name: `ppt/slides/slide${i + 1}.xml`, data: slideXml(s, i) });
      files.push({ name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, data: head + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>` });
    });
    return new Blob([zip(files)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  };

  SA.makeDeckHtml = function (slides, title) {
    const body = slides.map((s, i) => `<section class="s ${i === 0 ? 'cover' : ''}"><h1>${esc(s.title)}</h1><ul>${(s.bullets || []).map(b => `<li>${esc(b)}</li>`).join('')}</ul><small>${i + 1} / ${slides.length}</small></section>`).join('\n');
    return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title || '学习汇报')}</title><style>
body{margin:0;background:#1b1730;font-family:"Microsoft YaHei",sans-serif;color:#fff}section{display:none;width:100vw;height:100vh;box-sizing:border-box;padding:9vh 12vw;background:linear-gradient(135deg,#fff,#f1ecff)}section.on{display:block}section.cover{background:linear-gradient(135deg,#7c6cf0,#b879df);color:#fff}h1{font-size:5vw;margin:0 0 4vh}li{font-size:2.2vw;line-height:2;color:#4a4265}section.cover li{color:#fff}small{position:absolute;right:4vw;bottom:4vh;color:#9a92b2}
</style></head><body>${body}<script>let i=0,S=document.querySelectorAll('section');function go(n){i=(n+S.length)%S.length;S.forEach((s,k)=>s.classList.toggle('on',k===i))}go(0);addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' ')go(i+1);if(e.key==='ArrowLeft')go(i-1)});addEventListener('click',e=>go(i+1));<\/script></body></html>`;
  };
})();
