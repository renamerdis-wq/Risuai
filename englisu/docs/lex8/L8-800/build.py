import json,pathlib
d=pathlib.Path(__file__).parent
out=[]
for row in (d/'source.txt').read_text().splitlines():
 name,past,lv,mean,en=row.split('|')
 v,p=name.split()
 third=v[:-1]+'ies' if v in ('try','dry') else v+('es' if v.endswith(('ch','sh','ss','o')) else 's')
 ing=(v[:-1] if v.endswith('e') else v+v[-1] if v in ('get','shut','cut','drop','let','log','put','set','wrap','run') else v)+'ing'
 forms=list(dict.fromkeys([v,third,*past.split(),ing]))
 senses=[dict(id='main' if not i else 'alt'+str(i),ko=k,levelHint=lv) for i,k in enumerate(mean.split('/'))]
 pat=dict(t=[dict(oneOf=forms),p],mask=[0],sense='main',auto=False)
 out.append(dict(id='en.'+name.replace(' ','_'),display=name,revision=1,senses=senses,patterns=[pat],source='original',review='draft',tags=['daily'],late=True))
(d/'phrases8.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
splits=[]
for e in out:
 if e['display'] not in ['point out','hand in','hand out','write down','cross out','fill in','fill out','call off','switch off','switch on','throw away','try on','bring up','sort out','figure out','blow out','blow up','bring along','bring out','burn down','chase away','drop off','give away','hold up','knock down','leave out','look up','pull out','put back','put out','set up','take over','tear up','work out','wrap up']:continue
 v,p=e['display'].split()
 head=e['patterns'][0]['t'][0]
 splits.append(dict(id=e['id'],head=head['oneOf'],tail=p,pattern=dict(t=[head,dict(oneOf=['it','them']),p],sense='main',auto=False,mask=[0])))
(d/'split8.json').write_text(json.dumps(splits,ensure_ascii=False,indent=2)+'\n')
