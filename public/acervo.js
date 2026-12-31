const photo=(file,alt,post)=>({src:'fotos/'+file,alt,post})

// Acervo de reserva para quando o banco estiver indisponível.
export const collection=[
  {slug:'musica',category:'Música',title:'Som ao vivo',photos:[
    photo('guitarra.jpg','Guitarrista de roupa clara com guitarra turquesa sob luzes coloridas'),
    photo('palco.jpg','Cantor de óculos ao microfone sob luz azul','DXh6E-hjhpt'),
    photo('box.webp','Instrumentista sob luz verde no palco','DOKOc9hjlCC')
  ]},
  {slug:'danca',category:'Dança',title:'Em movimento',photos:[
    photo('danca.jpg','Dançarina abre a saia estampada no palco','DQpRqtDjtmw')
  ]},
  {slug:'urbana',category:'Urbana',title:'Blumenau',photos:[
    photo('blumenau.jpg','Escada metálica diante de uma parede azul em Blumenau','DXhv5kADzre')
  ]},
  {slug:'natureza',category:'Natureza',title:'Jardim noturno',photos:[
    photo('flores.webp','Flores amarelas iluminadas à noite','DLkatP-OmEw')
  ]}
]
