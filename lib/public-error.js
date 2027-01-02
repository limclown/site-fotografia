// Only messages explicitly marked here may cross the API boundary.
export class PublicError extends Error {}

export function apiErrorResponse(error) {
  return error instanceof PublicError
    ? {status:400,body:{error:error.message}}
    : {status:500,body:{error:'Não foi possível concluir a operação. Tente novamente.'}}
}
