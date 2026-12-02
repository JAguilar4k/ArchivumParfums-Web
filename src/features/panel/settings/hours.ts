/** A range of the hours of a week, as `PUT /panel/horario` takes it: day from 1 (Monday) to 7 (Sunday), "HH:MM". */
export interface Range {
  dia_semana: number
  inicio: string
  fin: string
}
