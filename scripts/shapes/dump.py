import json,struct,numpy as np
g=json.load(open('100m/package/map.geo.json'))['features']; w=json.load(open('/home/claude/travelos/data/world.json')); have={x['a'] for x in w}
A3=dict(l.split() for l in '''AND AD|ARE AE|AFG AF|ATG AG|AIA AI|ALB AL|ARM AM|AGO AO|ATA AQ|ARG AR|ASM AS|AUT AT|AUS AU|ABW AW|ALA AX|AZE AZ|BIH BA|BRB BB|BGD BD|BEL BE|BFA BF|BGR BG|BHR BH|BDI BI|BEN BJ|BLM BL|BMU BM|BRN BN|BOL BO|BES NL|BRA BR|BHS BS|BTN BT|BVT NO|BWA BW|BLR BY|BLZ BZ|CAN CA|CCK AU|COD CD|CAF CF|COG CG|CHE CH|CIV CI|COK CK|CHL CL|CMR CM|CHN CN|COL CO|CRI CR|CUB CU|CPV CV|CUW CW|CXR AU|CYP CY|CZE CZ|DEU DE|DJI DJ|DNK DK|DMA DM|DOM DO|DZA DZ|ECU EC|EST EE|EGY EG|ESH EH|ERI ER|ESP ES|ETH ET|FIN FI|FJI FJ|FLK FK|FSM FM|FRO FO|FRA FR|GAB GA|GBR GB|GRD GD|GEO GE|GUF FR|GGY GG|GHA GH|GIB GI|GRL GL|GMB GM|GIN GN|GLP FR|GNQ GQ|GRC GR|SGS GS|GTM GT|GUM GU|GNB GW|GUY GY|HKG HK|HMD HM|HND HN|HRV HR|HTI HT|HUN HU|IDN ID|IRL IE|ISR IL|IMN IM|IND IN|IOT IO|IRQ IQ|IRN IR|ISL IS|ITA IT|JEY JE|JAM JM|JOR JO|JPN JP|KEN KE|KGZ KG|KHM KH|KIR KI|COM KM|KNA KN|PRK KP|KOR KR|KWT KW|CYM KY|KAZ KZ|LAO LA|LBN LB|LCA LC|LIE LI|LKA LK|LBR LR|LSO LS|LTU LT|LUX LU|LVA LV|LBY LY|MAR MA|MCO MC|MDA MD|MNE ME|MAF MF|MDG MG|MHL MH|MKD MK|MLI ML|MMR MM|MNG MN|MAC MO|MNP MP|MTQ FR|MRT MR|MSR MS|MLT MT|MUS MU|MDV MV|MWI MW|MEX MX|MYS MY|MOZ MZ|NAM NA|NCL NC|NER NE|NFK NF|NGA NG|NIC NI|NLD NL|NOR NO|NPL NP|NRU NR|NIU NU|NZL NZ|OMN OM|PAN PA|PER PE|PYF PF|PNG PG|PHL PH|PAK PK|POL PL|SPM PM|PCN PN|PRI PR|PSE PS|PRT PT|PLW PW|PRY PY|QAT QA|REU FR|ROU RO|SRB RS|RUS RU|RWA RW|SAU SA|SLB SB|SYC SC|SDN SD|SWE SE|SGP SG|SHN SH|SVN SI|SJM NO|SVK SK|SLE SL|SMR SM|SEN SN|SOM SO|SUR SR|SSD SS|STP ST|SLV SV|SXM SX|SYR SY|SWZ SZ|TCA TC|TCD TD|ATF TF|TGO TG|THA TH|TJK TJ|TKL NZ|TLS TL|TKM TM|TUN TN|TON TO|TUR TR|TTO TT|TUV TV|TWN TW|TZA TZ|UKR UA|UGA UG|UMI US|USA US|URY UY|UZB UZ|VAT VA|VCT VC|VEN VE|VGB VG|VIR VI|VNM VN|VUT VU|WLF WF|WSM WS|XKX XK|YEM YE|MYT FR|ZAF ZA|ZMB ZM|ZWE ZW'''.split('|'))
o=open('rings.bin','wb'); names=[]; n=0; miss=set()
for f in g:
    a=A3[f['properties']['A3']]; miss.add(a) if a not in have else 0
    if a not in names: names.append(a)
    c=f['geometry']['coordinates']; c=c if f['geometry']['type']=='MultiPolygon' else [c]
    for p in c:
        for k,r in enumerate(p):
            v=np.array(r)[:,:2]; v=v[:-1] if (v[0]==v[-1]).all() else v
            if len(v)<3: continue
            q=np.round(v*1e5).astype(np.int32); o.write(struct.pack('<iii',names.index(a),k>0,len(q))); o.write(q.tobytes()); n+=1
json.dump(names,open('names.json','w')); print(n,'rings',len(names),'沒有的',sorted(have-set(names))); print('世界地圖沒有',miss)
