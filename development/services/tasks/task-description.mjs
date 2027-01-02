const MAX_DESCRIPTION_LENGTH=10000;

export function taskDescription(value=''){
 if(typeof value!=='string')throw Object.assign(Error('Invalid task description'),{status:400});
 const description=value.trim();
 if([...description].length>MAX_DESCRIPTION_LENGTH)throw Object.assign(Error('Invalid task description'),{status:400});
 return description
}

export {MAX_DESCRIPTION_LENGTH};
