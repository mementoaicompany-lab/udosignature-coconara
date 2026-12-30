"""Link the visible business details, guide and services on Coconara pages."""
def enrich(graph, config, route, page):
    base=config['baseUrl']
    website=next(x for x in graph if x['@type']=='WebSite')
    website['alternateName']=[config['name'], *[name for name in config['alternateName'] if name != website['name']]]
    webpage=next(x for x in graph if x['@type']=='WebPage')
    webpage['dateModified']=page.get('updatedAt',webpage['dateModified'])
    business=graph[0]
    # Per vehicle, per day, excluding limited and seasonal reductions.
    regular=[m['regular'] for m in config['pricing']['vehicles'].values()]
    business.update({'priceRange':f'₩{min(regular):,}–₩{max(regular):,}',
        '@type':'LocalBusiness','alternateName':'우도 코코나라',
        'logo':base+'assets/coconara-symbol.svg','image':base+'assets/store.webp',
        'hasMap':config['mapUrl']})
    business['specialOpeningHoursSpecification']=[{'@type':'OpeningHoursSpecification',
        'validFrom':e['date'],'validThrough':e['date'],'opens':'00:00','closes':'00:00'}
        for e in config['closures']]
    webpage['about']={'@id':base+'#organization'}
    for entity in graph:
        if entity['@type']=='Service':
            entity['@id']=base+route+'#rental'
            entity['mainEntityOfPage']={'@id':webpage['@id']}
            entity['description']=page['description']
            webpage['mainEntity']={'@id':entity['@id']}
        elif entity['@type']=='FAQPage':
            entity['isPartOf']={'@id':webpage['@id']}
            entity['publisher']={'@id':base+'#organization'}
            webpage['mainEntity']={'@id':entity['@id']}
    return graph
