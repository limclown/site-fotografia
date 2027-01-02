// A versão identifica as condições aceitas. Preserve versões antigas ao alterar o texto.
import {contractSections as firstSections,termsVersion as firstVersion} from './contract-v1.js'
export const termsVersion='limclown-eventos-v3'
const previousSections=[
  ['Orçamento e adicionais','O fotógrafo define o valor da cobertura conforme duração, local, horário e necessidades do evento. Não há pacotes. Hora extra, deslocamento, estacionamento, transporte e entrega urgente serão informados no orçamento ou aprovados por escrito antes da cobrança.'],
  ['Reserva e pagamento','As regras são aceitas ao solicitar a data. O fotógrafo informará o valor total na confirmação. A entrada corresponde a 30% desse valor e será descontada do total. O pagamento e a confirmação pelo fotógrafo reservam a data. Os 70% restantes deverão ser pagos até o início da cobertura. Até a confirmação, a data permanece disponível.'],
  ['Entrada não reembolsável','Após a confirmação do pagamento e da reserva, em caso de cancelamento pelo contratante, a entrada de 30% não será devolvida, respeitados os direitos legais de restituição e os limites de proporcionalidade. Ao pagar a entrada após receber o valor, o contratante concorda com esse valor e com esta condição.'],
  ['Responsabilidades do contratante','O organizador deve informar endereço, horários, restrições de fotografia e flash, atrações e momentos especiais. Deve providenciar acesso e credenciamento, comunicar mudanças, garantir condições razoáveis de segurança e pagar os valores acordados.'],
  ['Horários e horas extras','A cobertura ocorre nos horários contratados. Atrasos do evento não prorrogam automaticamente o término. Horas extras dependem da disponibilidade do fotógrafo e de aprovação prévia do valor. A cobertura poderá ser interrompida em caso de risco à integridade física, com registro do ocorrido.'],
  ['Entrega das fotografias','A referência é de até 10 dias úteis após o evento, salvo prazo diferente acordado no orçamento. A entrega será por galeria digital privada, com seleção e edição de cor, iluminação e enquadramento. Arquivos RAW e fotos descartadas ficam fora do serviço, salvo acordo específico. Qualquer quantidade mínima garantida constará no orçamento.'],
  ['Cancelamento e remarcação','O cancelamento deve ser comunicado por escrito. A remarcação depende da disponibilidade e de acordo entre as partes. A retenção da entrada deve respeitar a legislação aplicável e a proporcionalidade. Se o fotógrafo cancelar, o contratante poderá aceitar nova data ou receber a restituição cabível. Os direitos legais de arrependimento e de devolução serão respeitados quando aplicáveis.'],
  ['Uso das imagens','O contratante poderá usar as fotos entregues nas redes sociais e na divulgação do evento conforme a licença acordada. Campanhas comerciais de terceiros exigem negociação separada. Fotógrafo e organizador devem combinar como informar os participantes e obter as autorizações necessárias. A publicação em portfólio respeitará os direitos de imagem e as autorizações aplicáveis. Pedidos de remoção podem ser enviados a pics@limclown.com.br.']
]
export const identityNoticeVersion='limclown-identificacao-v1'
export const identityNotice='O CPF e o endereço residencial serão usados para identificar o contratante, executar a contratação e, quando necessário, resolver disputas e exercer direitos em processos judiciais, administrativos ou arbitrais. O acesso é restrito ao responsável pela contratação e aos prestadores necessários à operação. Os dados poderão ser compartilhados com profissionais jurídicos ou autoridades quando necessário ou exigido por lei. Serão mantidos pelo tempo necessário a essas finalidades e às obrigações legais. Para exercer seus direitos sobre os dados, escreva para pics@limclown.com.br.'
export const contractSections=[
  ...previousSections.slice(0,4),
  ['Identificação e proteção de dados',identityNotice],
  ['Segurança e danos no evento','O contratante deve providenciar condições razoáveis de segurança para a cobertura. Responde pelos danos materiais aos equipamentos e pelos danos físicos sofridos pelo fotógrafo quando decorrentes de ação ou omissão sua, de sua equipe ou de terceiros pelos quais legalmente responda, inclusive por falha nas medidas de segurança acordadas. A responsabilidade será apurada conforme a legislação e a participação de cada parte no dano. O fotógrafo não se colocará em situações de risco e poderá recusar uma atividade ou interromper a cobertura se houver perigo à sua integridade, comunicando o contratante assim que possível.'],
  ...previousSections.slice(4)
]
export function sectionsForVersion(version){
  if(version===termsVersion) return contractSections
  if(version==='limclown-eventos-v2') return previousSections
  if(version===firstVersion) return firstSections
  return null
}
export const entryCents=total=>Math.round(total*0.30)
export const money=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100)
