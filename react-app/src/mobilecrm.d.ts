type MobileCRMCallback<T = void> = (value: T) => void
type MobileCRMFailure = (error: string) => void

interface MobileCRMProperties {
  [key: string]: unknown
}

interface MobileCRMDynamicEntity {
  entityName: string
  id: string
  properties: MobileCRMProperties
  save(callback: (error?: string) => void): void
}

interface MobileCRMReferenceLike {
  entityName: string
  id: string
  primaryName: string
}

declare namespace MobileCRM {
  const bridge: {
    alert(message: string): void
  }

  namespace FetchXml {
    class Filter {
      type: 'and' | 'or'
      filters: Filter[]
      where(field: string, operator: string, value?: unknown): void
    }

    class Entity {
      filter?: Filter
      constructor(name: string)
      addAttribute(name: string): void
      orderBy(field: string, descending: boolean): void
    }

    class Fetch {
      count: number
      page: number
      constructor(entity: Entity)
      execute(
        output: 'DynamicEntities',
        success: MobileCRMCallback<MobileCRMDynamicEntity[]>,
        failure: MobileCRMFailure,
        scope?: unknown,
      ): void
    }
  }

  class DynamicEntity implements MobileCRMDynamicEntity {
    entityName: string
    id: string
    properties: MobileCRMProperties
    constructor(entityName: string, id?: string)
    static createNew(entityName: string): DynamicEntity
    static loadById(
      entityName: string,
      id: string,
      success: MobileCRMCallback<DynamicEntity>,
      failure: MobileCRMFailure,
      scope?: unknown,
    ): void
    static deleteById(
      entityName: string,
      id: string,
      success: MobileCRMCallback,
      failure: MobileCRMFailure,
      scope?: unknown,
    ): void
    save(callback: (error?: string) => void): void
  }

  class Reference implements MobileCRMReferenceLike {
    entityName: string
    id: string
    primaryName: string
    constructor(entityName: string, id: string, primaryName?: string)
  }

  namespace Application {
    function synchronize(backgroundOnly: boolean, ifNotSyncedBefore?: Date | null): void
    /** Foreground sync with native progress UI; forceLogin opens credentials dialog. */
    function synchronizeOnForeground(forceLogin: boolean): void
    function showAppLogin(): void
    function onSyncFinished(callback: MobileCRMCallback): void
    function writeFile(
      fileName: string,
      content: string,
      append: boolean,
      success: MobileCRMCallback,
      failure: MobileCRMFailure,
      scope?: unknown,
    ): void
    function readFile(
      fileName: string,
      success: MobileCRMCallback<string>,
      failure: MobileCRMFailure,
      scope?: unknown,
    ): void
    function openUrl(url: string): void
  }

  namespace UI {
    namespace HomeForm {
      function openHomeItemAsync(
        name: string,
        errorCallback?: MobileCRMFailure,
        scope?: unknown,
      ): void
      /** Hides the UI Replacement iframe and shows the classic native home form. */
      function hideUIReplacement(): void
      /** Restores the previously hidden UI Replacement iframe and hides the classic home form. */
      function restoreUIReplacement(): void
    }
  }

  namespace Services {
    type HttpWebResponse = { responseCode?: number; status?: number; responseText?: string }
    class HttpWebRequest {
      method: string
      contentType: string
      headers: Record<string, string>
      setBody(body: string, encoding?: string): void
      sendAsync?(url: string): Promise<HttpWebResponse>
      send(
        url: string,
        success: MobileCRMCallback<HttpWebResponse>,
        scope?: unknown,
      ): void
    }
  }
}
