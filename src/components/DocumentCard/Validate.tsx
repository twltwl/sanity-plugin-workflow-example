import {useEffect} from 'react'
import {useValidationStatus} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'

// Studio v7 no longer exports this type
export type ValidationStatus = ReturnType<typeof useValidationStatus>

type ValidateProps = {
  documentId: string
  type: string
  onChange: (validation: ValidationStatus) => void
}

// Document validation is siloed into its own component
// Because it's not performant to run on a lot of documents
export default function Validate(props: ValidateProps) {
  const {documentId, type, onChange} = props
  const {isValidating, validation = []} = useValidationStatus(documentId, type)

  useEffect(() => {
    onChange({isValidating, validation})
  }, [onChange, isValidating, validation])

  return null
}
