import {seal,unseal} from './chat-log.js'
import {brazilianStates} from '../public/contractor.js'
import {PublicError} from './public-error.js'

const context='booking-contractor-identity:v1'
const maxBytes=2048
const invalid='Confira o CPF e o endereço residencial.'

export function validCpf(value){
  if(typeof value!=='string' || !/^[\d.\- ]+$/.test(value)) return false
  const digits=value.replace(/\D/g,'')
  if(digits.length!==11 || /^(\d)\1{10}$/.test(digits)) return false
  for(const size of [9,10]){
    let sum=0
    for(let i=0;i<size;i++) sum+=Number(digits[i])*(size+1-i)
    const remainder=(sum*10)%11
    if((remainder===10?0:remainder)!==Number(digits[size])) return false
  }
  return true
}

export function validateIdentity(input){
  if(!input || !validCpf(input.cpf)) throw new PublicError('Informe um CPF válido.')
  const source=input.address
  if(!source || typeof source!=='object') throw new PublicError(invalid)
  function part(key,max,required=true){
    const value=typeof source[key]==='string'?source[key].trim():''
    if((required && !value) || value.length>max || /[\u0000-\u001f\u007f]/.test(value)) throw new PublicError(invalid)
    return value
  }
  const address={street:part('street',160),number:part('number',24),complement:part('complement',80,false),
    district:part('district',100),city:part('city',100),state:part('state',2).toUpperCase(),
    postalCode:part('postalCode',9,false)}
  if(!brazilianStates.includes(address.state) || (address.postalCode && !/^\d{5}-?\d{3}$/.test(address.postalCode))) throw new PublicError(invalid)
  address.postalCode=address.postalCode.replace(/\D/g,'')
  return {cpf:input.cpf.replace(/\D/g,''),address}
}

export function protectIdentity(identity,secret,bookingId){
  const bytes=Buffer.from(JSON.stringify(identity))
  if(bytes.length>maxBytes) throw Error(invalid)
  return seal(bytes,secret,bookingId,context,bookingId).toString('base64url')
}

export function openIdentity(value,secret,bookingId){
  try {
    const bytes=unseal(Buffer.from(value,'base64url'),secret,bookingId,context,bookingId,maxBytes)
    return validateIdentity(JSON.parse(bytes.toString('utf8')))
  } catch {throw Error('Não foi possível consultar os dados protegidos do contratante.')}
}
