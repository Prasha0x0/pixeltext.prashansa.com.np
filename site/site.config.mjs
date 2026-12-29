const domain = 'pixeltext.prashansa.com.np';
const repo = 'https://github.com/Prasha0x0/' + domain;
const config = {
  name: 'PixelText', slug: 'pixeltext', domain, worker: domain.replaceAll('.', '-'),
  description: 'Lift English and Nepali words off a picture. Read locally in your browser and inspect the places where the reader slips.',
  author: 'Prashansa Tuladhar', repo, licence: 'MIT',
  links: {portfolio:'https://prashansa.com.np', projects:'https://wia.prashansa.com.np', repo,
    colab:'https://colab.research.google.com/github/Prasha0x0/'+domain+'/blob/main/notebooks/pixeltext.ipynb', data:repo+'/tree/main/data'},
  palette: { light:{paper:'#f5f0e7',ink:'#28231f',muted:'#62564b',line:'#a39481'},
    dark:{paper:'#221e1b',ink:'#fff4df',muted:'#d5c5af',line:'#8b7862'} },
  accent:{light:'#305f65',dark:'#a1ced1'}, classes:['#57838a','#d5964a'],
  fonts:{display:'Newsreader, Georgia, serif',body:'Manrope, system-ui, sans-serif'},
  pages:{story:true,lab:true,paper:true,about:true},
  film:{duration:21,chapters:[
    {id:'paper',start:0,still:2,label:'Paper',title:'Lift the words off a picture',detail:'Read this tea menu in English and Nepali.',reading:'The light grazes the headline stroke of the Nepali word for tea. The raised ink stands over the place where the reader found it.'},
    {id:'scan',start:4,still:7,label:'Scan',title:'Each word has an address',detail:'The beam finds the places where the reader saw ink.',reading:'Letters rise inside their original boxes. Box height and confidence both affect how far they rise.'},
    {id:'proof',start:9.35,still:10.6,label:'Proof',title:'Keep the mistake in sight',detail:'The first box the reader finds in the blurred footer says “qT”.',reading:'The lifted words face forward. Amber type and a dotted underline mark an uncertain reading.'},
    {id:'return',start:17,still:17.2,label:'Return',title:'Back to the page',detail:'Follow the marked word back to the ink.',reading:'The clean reading settles beside the original menu. The camera returns to the raised strokes in the milk tea line.'}],
    poster:{wide:0,tall:0,og:7,card:0},loop:{start:0,travel:6.4,length:7}}
};
export const routes=['/','/lab/','/paper/','/about/'];
export default config;
